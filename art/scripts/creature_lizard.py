# Creatures: what the big lizards share (creature_def_dragon.py, creature_def_iguana.py): how a sprawling body moves, and
# the small things of a lizard's head: lids that close from below, a tongue that comes out through a shut mouth.
#
# The walk. A lizard's legs stand out to the sides, so its stride comes as much from the trunk as from the legs: the pelvis
# swings forwards with the hind foot that is in the air, the shoulders the other way with the forefoot opposite, and the
# trunk between them bends from side to side in time, hollow on the side whose hind foot comes forwards. The bend runs on
# down the tail as a wave. The head stays nearly still. Feet land in the lateral sequence, a hind foot and the forefoot
# across from it nearly together.
import numpy as np
from creature_core import P, normalize
from creature_rig import curve, TAU


def cos1(c, ph=0.0): return np.cos(TAU * (c.u - ph))


def headings(c, G, a, ph=0.0, bias=0.0, tail=1.0, wave=.62):
    """Swings the trunk and tail from side to side. a: how far the pelvis turns (degrees); ph: when the left hind foot
    lands; bias: a steady bend to the left over the trunk (degrees, for a turn); wave: how much of a wave the tail holds."""
    n = c.rig.names; spine = [b for b in ('spine1', 'spine2', 'chest') if b in n]; neck = sorted(b for b in n if b[:4] == 'neck'); tails = sorted(b for b in n if b[:4] == 'tail')
    hip = -a * cos1(c, ph); chest = G.get('chest', .85) * a * cos1(c, ph - .09)
    c.add('hips', yaw=hip - bias * .5); c.move('hips', x=G['k'] * .012 * a / 10 * cos1(c, ph) * 1.6)
    c.chain(spine, yaw=chest - hip + bias, w=[.8, 1, .9][:len(spine)])
    c.chain(neck + ['head'], yaw=-chest * .86 + bias * .45)
    last = hip * 0; m = len(tails)
    for i, b in enumerate(tails):       # each part's own way in the world, a wave that lags and grows towards the tip
        q = (i + .6) / m; way = -a * tail * (1 + .75 * q) * cos1(c, ph + wave * q) - bias * .9 * q; c.add(b, yaw=way - (last if i else hip)); last = way


def lay(c, up=0.0, bones='tail', floor=None):
    """Bends a chain up or down so that it lies along its rest heights (up: so much higher, a number or one per joint),
    whatever the body does: a tail trails over the ground instead of sinking into it."""
    r = c.rig; B = sorted(b for b in r.names if b.startswith(bones)); up = np.broadcast_to(np.asarray(up, float), (len(B),)) if np.ndim(up) < 2 else up
    for i, b in enumerate(B):
        k = r.ix[b]; tip = r.pos[B[i + 1]] if i + 1 < len(B) else r.tip[b]; R, T = c.fk(); d = tip - r.rest[k]; L = np.linalg.norm(d); w = (R[:, k] @ d[None, :, None])[..., 0]; want = tip[2] + (up[i] if np.ndim(up) < 2 else up[:, i])
        if floor is not None: want = np.maximum(want, floor)
        c.add(b, pitch=-np.degrees(np.arcsin(np.clip((want - T[:, k, 2]) / L, -.95, .95)) - np.arcsin(np.clip(w[:, 2] / L, -1, 1))))
    return c


def pulse(u, at, wide):
    """A bump of height 1 at phase `at`, `wide` across, round the clip."""
    d = np.abs(np.mod(u - at + .5, 1) - .5); return np.where(d < wide / 2, .5 + .5 * np.cos(TAU * d / wide), 0)


def flick(c, G, times, wide=None, out=1.0):
    """The tongue: out through the notch in the lips, up and down once or twice, and in."""
    if 'tongue' not in c.rig.ix: return c
    w = (wide or .75) / c.T; o = np.zeros(c.n); s = np.zeros(c.n)
    for t in times:
        d = np.mod(c.u - t + .5, 1) - .5; e = np.where(np.abs(d) < w / 2, 1 - np.clip((np.abs(d) - w * .22) / (w * .28), 0, 1) ** 2 * (3 - 2 * np.clip((np.abs(d) - w * .22) / (w * .28), 0, 1)), 0); o = np.maximum(o, e); s += e * np.sin(TAU * d / w * 1.9)
    f = np.array(G['tongue'], float); c.move('tongue', f=f[0] * o * out, z=f[1] * o * out); c.add('tongue', pitch=-4 * o + 13 * s); c.add('tongue2', pitch=-16 * o + 20 * s); return c


def blink(c, times, secs=.34):
    if 'lid.L' not in c.rig.ix: return c
    b = np.zeros(c.n)
    for t in times: b = np.maximum(b, np.clip(1.6 * pulse(c.u, t, max(secs / c.T, 2.4 / c.n)), 0, 1))
    c.add('lid.L', roll=c.rig.D.LID * b); c.add('lid.R', roll=-c.rig.D.LID * b); return c


def shut_eyes(c, how): c.add('lid.L', roll=c.rig.D.LID * how); c.add('lid.R', roll=-c.rig.D.LID * how); return c


def throat(c, amp, k=1, ph=0.0, add=0.0):
    """The skin under the jaw moving with the breath (a lizard's shows more than its ribs)."""
    if 'throat' in c.rig.ix: c.s[:, c.rig.ix['throat']] = 1 + amp * (.5 - .5 * np.cos(TAU * (k * c.u + ph))) + add
    return c


def stand(c, G, x=0.0, back=0.0):
    for l in c.rig.legs: s = 1 if l.endswith('L') else -1; c.foot(l, x * s, back)
    return c


def lizard(rig, Clip, G):
    """The clips of a big lizard from its table of numbers. G: k size (m, a leg's worth), shut (degrees the jaw is sculpted
    open), tongue (how far it comes out: forwards, up), belly (how far the body sinks to lie), and one table a clip."""
    out = []; k = G['k']; shut = G['shut']; neck = sorted(b for b in rig.names if b[:4] == 'neck'); spine = [b for b in ('spine1', 'spine2', 'chest') if b in rig.names]; tails = sorted(b for b in rig.names if b[:4] == 'tail'); H, F = ('hind.L', 'hind.R'), ('fore.L', 'fore.R')
    def new(nm, T, fps, **q): c = Clip(rig, nm, T, fps, **q); c.add('jaw', shut); return c
    def coil(c, yaw, sway=0, lag=.07): c.chain(tails, yaw=yaw, amp_yaw=sway, lag=lag, w=np.linspace(.6, 1.35, len(tails)))
    turns = lambda c, a: a * curve([(0, 0), (.10, .1), (.17, 1), (.42, .94), (.50, -.55), (.76, -.75), (.86, 0)], c.u)      # looks one way, holds it, then the other

    g = G['idle']; c = new('idle', g['T'], 15, fade=.6); c.breathe(.05, 3); throat(c, .10, 6)
    c.move('hips', z=-G.get('drop', .06) * k + .004 * k * c.sin(3)); c.add('hips', yaw=2.0 * c.sin(1, .1)); c.chain(spine, yaw=-4 * c.sin(1, .1)); c.chain(neck, pitch=g.get('neck', 6) + 1.5 * c.sin(1, .2), yaw=turns(c, g.get('yaw', 20))); c.add('head', yaw=turns(c, g.get('yaw', 20) * .55), pitch=g.get('head', -4) + 2 * c.sin(2, .1), roll=turns(c, 3))
    coil(c, 14, 2.2); lay(c); flick(c, G, g.get('flicks', [.24, .30, .66])); blink(c, [.16, .49, .87]); stand(c, G); out.append(c.solve())

    # lying in the sun: the belly on the ground, the legs spread and slack, the chin down for much of it
    g = G['bask']; c = new('bask', g['T'], 12, fade=1.3, note='lies on its belly; the ground is at the same height as the feet'); c.breathe(.055, 2); throat(c, .08, 4); down = g.get('chin', 1) * curve([(0, 1), (.36, 1), (.46, .0), (.74, .1), (.88, 1)], c.u)
    c.move('hips', z=-G['belly']); c.add('hips', pitch=g.get('tip', 0)); c.chain(spine, yaw=g.get('bend', 13), pitch=g.get('sag', 0)); c.chain(neck, pitch=g['neck'] - g['down'] * down, yaw=g.get('bend', 13) * .5 + (1 - down) * g.get('yaw', 14)); c.add('head', pitch=g['head'] + g['level'] * down, yaw=(1 - down) * 5); coil(c, g.get('coil', -34), .5); hz = np.array([(rig.pos[tails[i + 1]] if i + 1 < len(tails) else rig.tip[tails[i]])[2] for i in range(len(tails))]); lay(c, -G['belly'] * (hz - hz[-1]) / (rig.rest[rig.ix[tails[0]], 2] - hz[-1]))        # (the tail sinks with the hips, less and less towards its tip)
    blink(c, [.10, .55], .5); shut_eyes(c, .5 * down * (1 - pulse(c.u, .10, .1))); flick(c, G, [.56, .62])
    for l in rig.legs: s = 1 if l.endswith('L') else -1; x, f, yaw = g[l.split('.')[0]]; e = 1 if s > 0 else g.get('uneven', .55); c.foot(l, s * x * e, f * e, 0, 0, 0, s * yaw * e)
    out.append(c.solve())

    # the nose to the ground: smelling it out with the tongue, or nibbling; the dragon scrapes with a forefoot
    g = G['graze']; c = new('graze', g['T'], 15, fade=.8, note=g.get('note', 'smells the ground')); c.breathe(.04, 3); throat(c, .10, 6); dig = curve([(0, 0), (.50, 0), (.56, 1), (.88, 1), (.94, 0)], c.u) * g.get('dig', 0); st = 5 / .38
    c.move('hips', z=-G.get('drop', .06) * k); c.chain(spine, pitch=-g.get('bow', 7), yaw=3 * c.sin(1, .1)); c.add('head', pitch=g['head']); a = c.reach(neck, [1.2] + [1] * (len(neck) - 1), 'jaw', rig.D.TIP['jaw'], g['z']); c.chain(neck, pitch=a, w=[1.2] + [1] * (len(neck) - 1)); c.chain(neck, yaw=g.get('sweep', 16) * c.sin(1, .02), pitch=2.0 * c.sin(3)); c.add('head', yaw=6 * c.sin(1, .02), roll=4 * c.sin(1, .3)); coil(c, -10, 2.5); lay(c)
    nib = g.get('nibble', 0); c.add('jaw', pitch=-nib * np.clip(c.sin(6), 0, 1) * (1 - np.clip(c.sin(1, .4) * 3, 0, 1))); flick(c, G, g.get('flicks', [.05, .14, .23, .32, .41]), .5); blink(c, [.45, .95]); w = np.mod(c.u * round(g['T'] * 1.6), 1); pull = np.where(w < .55, .5 - w / .55, -.5 + (w - .55) / .45); lift = np.where(w < .55, 0, np.sin(np.pi * (w - .55) / .45))
    stand(c, G); c.foot('fore.L', 0, dig * k * (.10 + .30 * pull), dig * k * (.015 + .16 * lift), dig * 14 * (1 - lift), dig * 10); out.append(c.solve())

    # walking, straight and round a bend either way (turn: 1 / the bend's radius, + to the left)
    for nm, src, turn in (('walk', 'walk', 0), ('walk_l', 'walk', 1), ('walk_r', 'walk', -1), ('run', 'run', 0)):
        g = G[src]; q = turn / g['bend'] if turn else 0; c = new(nm, g['T'], g.get('fps', 30), speed=g['v'], fade=.3, note=g.get('note', '') if not turn else 'round a bend: turn it by turn_per_m for every metre walked, and no foot slides'); c.breathe(.03, 1); throat(c, .06, 2); ph = g['phase']; c.add('jaw', -g.get('gape', 0))
        headings(c, g | {'k': k}, g['swing'], ph['hind.L'], bias=np.degrees(q * G['trunk']) * 1.0, tail=g.get('tail', 1), wave=g.get('wave', .62))
        c.move('hips', z=-g.get('drop', .05) * k + g.get('bob', .02) * k * c.sin(2, .10 - 2 * ph['hind.L'])); c.add('hips', roll=g.get('roll', 3) * c.sin(1, .05 - ph['hind.L'])); c.chain(spine, roll=-g.get('roll', 3) * 1.8 * c.sin(1, .02 - ph['hind.L']), pitch=.6 * c.sin(2, .2)); c.chain(neck, pitch=g.get('neck', 3)); c.add('head', pitch=g.get('head', -3) + .8 * c.sin(2, .3), roll=g.get('roll', 3) * .6 * c.sin(1, .02 - ph['hind.L']))
        lay(c, g.get('up', .0)); flick(c, G, g.get('flicks', []), .55); c.gait(duty=g['duty'], phase=ph, lift=g['lift'], toe=g['toe'], foot=g['foot'], width=g.get('width'), shift=g.get('shift'), swingtoe=g.get('swingtoe'), arc=.46, late=g.get('late', .62), yaw=g.get('out', 0), turn=q); out.append(c.settle())

    # something is there: the forequarters pushed up on straight arms, the head high and turned to it
    g = G['look']; c = new('look', g['T'], 15, fade=.7, note='the game turns the neck further towards what it watches'); c.breathe(.06, 3); throat(c, .14, 6); c.move('hips', z=-G.get('drop', .06) * k * .6); c.add('hips', pitch=g.get('body', 5)); c.chain(spine, pitch=g.get('body', 5) * .8); c.chain(neck, pitch=g['neck'] + 1.5 * c.sin(1, .1), yaw=3 * c.sin(1)); c.add('head', pitch=g['head'] + 2 * c.sin(1, .2), roll=-g.get('roll', 5) + 2 * c.sin(1, .1), yaw=3 * c.sin(1, .05)); coil(c, 18, 3); lay(c); flick(c, G, g.get('flicks', [.12, .20, .52, .60, .84])); blink(c, [.36, .74]); stand(c, G); out.append(c.settle())

    # the threat (the dragon's hiss) or the iguana's bobbing head
    g = G['call']; c = new('call', g['T'], 24, loop=False, fade=.45, note=g['note']); u = c.u; m = curve([(0, 0), (.16, 1), (.30, 1.05), (.80, 1), (.97, 0)], u); o = curve([(0, 0), (.14, 0), (.25, 1), (.74, .9), (.86, 0)], u); c.s[:, rig.ix['breath']] = 1 + g.get('swell', .16) * m + .02 * o * np.sin(TAU * 3 * u)
    if 'throat' in rig.ix: c.s[:, rig.ix['throat']] = 1 + g.get('bag', .9) * m + .05 * o * np.sin(TAU * 23 * u)
    bob = g.get('bob', 0) * m * curve([(0, 0), (.20, 0), (.25, 1), (.30, 0), (.36, .8), (.41, 0), (.46, .9), (.51, 0), (.56, .55), (.60, 0), (.65, .5), (.69, 0), (.74, .4), (.78, 0)], u)
    c.move('hips', z=-G.get('drop', .06) * k); c.add('hips', pitch=g.get('body', 2) * m); c.chain(spine, pitch=g.get('body', 2) * m, yaw=g.get('arch', 10) * m); c.chain(neck, pitch=G['idle'].get('neck', 6) + (g['neck'] - G['idle'].get('neck', 6)) * m + bob, yaw=-g.get('arch', 10) * m * .8); c.add('head', pitch=G['idle'].get('head', -4) + (g['head'] - G['idle'].get('head', -4)) * m + bob * .5, roll=g.get('roll', 0) * o); c.add('jaw', pitch=-g.get('gape', 26) * o - .8 * o * np.sin(TAU * 19 * u)); coil(c, 14 + g.get('lash', 30) * curve([(0, 0), (.3, 1), (.5, .5), (.62, 1.1), (.9, 0)], u), g.get('quiver', 0)); lay(c); blink(c, [.93]); stand(c, G); out.append(c.settle())

    # in the water: the legs laid back along the sides, the whole of it a wave
    g = G['swim']; c = new('swim', g['T'], 24, speed=g['v'], fade=.6, note='the water lies draft_m over the feet'); c.stance = {}; n = len(tails); a = g['swing']
    c.add('hips', yaw=-a * cos1(c)); c.chain(spine, yaw=a * 1.7 * cos1(c, -.10)); c.chain(neck + ['head'], yaw=-a * .75 * cos1(c, -.10)); c.chain(neck, pitch=g.get('neck', 8)); c.add('head', pitch=g.get('head', -4)); last = -a * cos1(c)
    for i, b in enumerate(tails): q = (i + .6) / n; way = -a * (1 + 1.5 * q) * cos1(c, .85 * q); c.add(b, yaw=way - last); last = way
    lay(c, [rig.rest[rig.ix[tails[0]], 2] * g.get('level', .92) - (rig.pos[tails[i + 1]] if i + 1 < n else rig.tip[tails[i]])[2] for i in range(n)])
    for l in rig.legs: s = 1 if l.endswith('L') else -1; x, f, z, toe = g[l.split('.')[0]]; c.foot(l, s * x, f * k, z * k, toe, 0, -s * 12)
    out.append(c.solve()); return out


# ---------- small parts ----------
def lid(c, r, look=(1, -.2, .05), open_=-100, seg=10, rings=4, half=66):
    """A lower lid: a cap of a sphere a little bigger than the eye, turned down out of the way (open_ degrees of roll about
    the way the animal faces) at rest. The bone 'lid.L' turns it up over the eye by -open_."""
    from creature_rig import euler
    ax = normalize(np.array(look, float)); s = normalize(np.cross([0, 0, 1.0], ax)); t = np.cross(ax, s); V = [ax * r]; F = []
    for i in range(1, rings + 1):
        for j in range(seg): a, b = np.radians(half) * i / rings, TAU * j / seg; V.append(r * (np.cos(a) * ax + np.sin(a) * (np.cos(b) * s + np.sin(b) * t)))
    for j in range(seg): F.append((0, 1 + j, 1 + (j + 1) % seg))
    for i in range(rings - 1):
        for j in range(seg): a, b = 1 + i * seg + j, 1 + i * seg + (j + 1) % seg; F.append((a, a + seg, b + seg, b))
    V = np.array(V) @ euler(roll=open_).T; return V + P(*c), F, np.zeros(len(V))


def tongue(root, way, up, long, wide, fork=.42, seg=6, rings=7):
    """A lizard's tongue: a flat strap that splits in two. root: P-style (x, f, z); way: unit (f, z) it points; returns
    (verts, faces, t) for the left half, its middle on x = 0, and each vertex's place along it."""
    root = np.array(root, float); d = np.array([way[0], way[1]]) / np.hypot(*way); V, F, t = [], [], []
    for i in range(rings + 1):
        q = i / rings; w = wide * (1 - .35 * q) if q < 1 - fork else wide * .30 * (1 - ((q - 1 + fork) / fork) ** 2 * .85); mid = 0 if q < 1 - fork else wide * (.33 + .75 * (q - 1 + fork) / fork); h = wide * .30 * (1 - .6 * q); lo = 0 if q < 1 - fork else mid - w; hi = mid + w; c = root[1:] + d * long * q
        for x, z in ((lo, h), (hi * .7 + lo * .3, h * .9), (hi, 0), (hi * .7 + lo * .3, -h * .8), (lo, -h)): V.append(P(x, c[0] - d[1] * z, c[1] + d[0] * z)); t.append(q)
    for i in range(rings):
        for j in range(4): a, b = i * 5 + j, i * 5 + j + 1; F.append((a, b, b + 5, a + 5))
        if (i + 1) / rings > 1 - fork: F.append((i * 5 + 4, i * 5, i * 5 + 5, i * 5 + 9))
    F.append((0 + rings * 5, 1 + rings * 5, 2 + rings * 5, 3 + rings * 5)); F.append((rings * 5, rings * 5 + 3, rings * 5 + 4)); return np.array(V), F, np.array(t)


def digit(name, base, ang, long, r, bones, lift=.0, group='fore', k=.012, n=14, arch=.35):
    """One toe: base (x, f, z), the way it points (degrees outwards from straight ahead), its length and thickness, with its
    knuckle a little raised."""
    from creature_core import Tube
    s, c = np.sin(np.radians(ang)), np.cos(np.radians(ang)); at = lambda q, z: (base[0] + s * long * q, base[1] + c * long * q, z); z = base[2]
    return Tube(name, [at(-.15, z) + (r * 1.05, r, r), at(.28, z + r * arch) + (r * 1.02, r * 1.02, r), at(.62, r * 1.05) + (r * .92, r * .9, r * .95), at(1.0, r * .82) + (r * .70, r * .72, r * .76)], k=k, bones=bones, n=n, soft=.03, group=group, cap=.8)


def claw(base, ang, long, clen, r, seg, rings):
    """The claw at a toe's end: a hook, deeper than wide."""
    from creature_core import horn, orient
    s, c = np.sin(np.radians(ang)), np.cos(np.radians(ang)); at = lambda q, z: (base[0] + s * (long + q), base[1] + c * (long + q), z)
    v, f, t = horn([at(-.35 * clen, r * .95), at(.30 * clen, r * 1.30), at(.75 * clen, r * .85), at(clen, r * .05)], [r * .62, r * .60, r * .34, 0], seg, rings, axis=(c, s, 0), flat=.62); return v, orient(v, f), t


def wet(X, col, h, rough, dark):
    """The eye's edge: a thin dark rim, wet, and small smooth skin round it."""
    from creature_core import smooth
    from creature_skin import hexc, mix
    E = X.D.EYE; q = np.linalg.norm(X.p - P(*E['c']), axis=1) / E['r']; m = X.skin; rim = np.where(m, 1 - smooth(1.02, 1.30, q), 0); near = np.where(m, 1 - smooth(1.35, 2.0, q), 0)
    col = mix(col, hexc(dark)[None], .85 * rim); rough = rough + (.16 - rough) * rim; return col, h * (1 - .75 * near) + near * .035 * E['r'] * np.sin(q * 26) * (1 - rim), rough


def small(X, col, h, rough, lidc, tonguec):
    """The skin of the lids and the tongue: two colours each, dark to light."""
    from creature_skin import hexc, mix
    k = X.mat == 'lid'
    if k.any(): q = X.p[k]; col[k] = mix(hexc(lidc[0]) * np.ones((k.sum(), 3)), hexc(lidc[1])[None], X.noise(.004 * X.D.SIZE, 2)[k]); rough[k] = .5; h[k] = 0
    k = X.mat == 'tongue'
    if k.any(): col[k] = mix(hexc(tonguec[0]) * np.ones((k.sum(), 3)), hexc(tonguec[1])[None], X.t[k]); rough[k] = .28; h[k] = 0
    return col, h, rough

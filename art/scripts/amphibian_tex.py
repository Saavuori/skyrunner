# Sky Runner aircraft: the Tide Runner's textures, through the shared atlas, bake and image code of sr_tex.py with its own
# paint: teal over cream with a coral line that rises aft like a wave, composite panels instead of rivets, a salt line,
# a wood-free modern cabin in sand and grey. Also its export (sr_export.py) with its own far-copy budget.
import math, os, time
import numpy as np
import bpy
import sr_common as C
import sr_tex as T
import sr_export as E
import amphibian_build as A
from sr_build import Z
from sr_tex import MAT, base_tables, decal, fbm, finish, face_int, lin, line, mix, rivets, soot, sstep, vnoise, weather_common

TEAL, CREAM, CORAL, INK = (0.020, 0.400, 0.440), (0.905, 0.890, 0.845), (0.930, 0.330, 0.205), (0.045, 0.13, 0.16)
T.LIVERY['tide'] = dict(main=TEAL, belly=CREAM, pin=CORAL, letters=TEAL, under=CREAM, tips=CORAL, script=CREAM)
MAT[Z['paint_white']] = (CREAM, 0.30, 0.0)
MAT[Z['int_leather']] = ((0.60, 0.47, 0.34), 0.55, 0.0)
MAT[Z['int_plastic']] = ((0.60, 0.60, 0.57), 0.6, 0.0)
MAT[Z['int_fabric']] = ((0.17, 0.27, 0.29), 0.9, 0.0)
MAT[Z['int_carpet']] = ((0.115, 0.13, 0.135), 0.95, 0.0)
MAT[Z['int_belt']] = ((0.80, 0.27, 0.14), 0.75, 0.0)
MAT[Z['int_panel']] = ((0.10, 0.11, 0.115), 0.6, 0.0)
MAT[Z['int_glare']] = ((0.045, 0.05, 0.052), 0.85, 0.0)
MOVING = T.CONTROLS + ('WingPanelL', 'WingPanelR')
FONT, SCRIPT = r"C:\Windows\Fonts\bahnschrift.ttf", r"C:\Windows\Fonts\segoescb.ttf"


def cls_of(name):
    n = name.split('body.', 1)[-1]
    for k, v in (('hull', 1), ('wingmid', 2), ('fin', 3), ('stab', 3), ('nac', 6), ('sponson', 5)):
        if n.startswith(k):
            return v
    return 7


def prep(ac):
    body = T._flatten_into(ac, 'Body', cls_fn=cls_of)
    T._split_paint(body, ac)
    for n in MOVING:
        o = T.node(ac, n); face_int(o, 'cls', 2 if n.startswith('Wing') else 4); T._split_paint(o, ac)
    T._flatten_into(ac, 'Cockpit', keep=('PanelFace',) + A.CONTROLS_IN)
    for o in T.objs_of(ac):
        if o.type != 'MESH':
            continue
        ms = [m for m in o.data.materials if m is not None]
        if len(ms) < len(o.data.materials) and ms:
            o.data.materials.clear()
            for m in dict.fromkeys(ms):
                o.data.materials.append(m)
            o.data.polygons.foreach_set('material_index', np.zeros(len(o.data.polygons), np.int32))


def rect(a, b, a0, a1, b0, b1, rr=0.03):
    qa = np.abs(a - (a0 + a1) / 2) - ((a1 - a0) / 2 - rr); qb = np.abs(b - (b0 + b1) / 2) - ((b1 - b0) / 2 - rr)
    return np.hypot(np.maximum(qa, 0), np.maximum(qb, 0)) + np.minimum(np.maximum(qa, qb), 0) - rr


def wave(z):
    """the paint's line along the hull: low at the bow, a crest past the cabin, up into the tail"""
    return A.cr([(-3.3, -0.150), (-2.6, -0.135), (-1.7, -0.215), (-0.7, -0.29), (0.3, -0.235), (1.2, -0.10), (2.0, 0.02), (2.9, 0.13), (4.1, 0.24)])(z)


def synth_ext(ac, D, ctx):
    P, N, zone, cls, edge = D['P'], D['N'], D['zone'], D['cls'], D['edge']
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; ax = np.abs(x)
    col, rough, metal = base_tables(D, ac, TEAL)
    paint = zone == Z['paint']; h = np.zeros(len(P), np.float32); aa = 0.003
    def put(sel, colour, cov):
        col[:] = mix(col, np.broadcast_to(lin(colour), col.shape), np.asarray(cov, np.float32) * sel)
    def band(t, a, b, s=aa):
        return sstep(-s, s, t - a) * sstep(-s, s, b - t)
    # the hull: teal above the wave, cream below, the coral line under it swelling aft
    hull = paint & np.isin(cls, (1, 7)); yb = wave(z).astype(np.float32); d = yb - y
    put(hull, CREAM, sstep(-aa, aa, d))
    t = np.clip((z + 3.2) / 7.2, 0, 1); w = 0.018 + 0.062 * np.sin(np.pi * t) ** 1.5
    put(hull, CORAL, band(d, 0.022, 0.022 + w)); put(hull, TEAL, band(d, 0.036 + w, 0.044 + w))
    # sponsons cream with a coral tip; the bottoms stay cream
    sp = paint & (cls == 5); put(sp, CREAM, np.ones(len(P))); put(sp, CORAL, sstep(-aa, aa, ax - 1.44)); put(sp, TEAL, band(ax, 1.395, 1.425))
    # the wing: cream, coral ends, a teal leading band on the outer panels, teal at the root to meet the pod
    wing = paint & ((cls == 2) | ((cls == 4) & (z < 2.4))); put(wing, CREAM, np.ones(len(P)))
    top = N[:, 1] > 0.0
    put(wing, CORAL, sstep(-aa, aa, ax - 4.74)); put(wing, TEAL, band(ax, 4.64, 4.70))
    lead = z - A.wle(ax); put(wing & (cls == 2), TEAL, sstep(-aa, aa, 0.115 - lead) * (ax < 4.64))
    swash = 0.60 + 0.34 * np.clip((lead) / 1.3, 0, 1) ** 1.4      # the root's colour follows the pod back in a curve
    put(wing & top, TEAL, sstep(-aa, aa, swash - ax)); put(wing & top, CORAL, band(ax, swash + 0.025, swash + 0.055))
    # the pod: teal, a cream belly
    nac = paint & (cls == 6); yn = 0.905 + 0.10 * sstep(0.1, 1.3, z); put(nac & (y > 0.86), CREAM, sstep(-aa, aa, yn - y)); put(nac & (y > 0.86), CORAL, band(y, yn + 0.018, yn + 0.036))
    # the tail: teal with three waves of cream and coral on fin and rudder, the tailplane cream with coral tips
    ver = paint & (np.isin(cls, (3, 4))) & (z > 2.4) & (np.abs(N[:, 0]) > 0.35) & (ax < 0.15); hor = paint & np.isin(cls, (3, 4)) & (z > 2.4) & ~ver & (np.abs(y - A.STAB_Y) < 0.09)
    put(hor, CREAM, np.ones(len(P))); put(hor, CORAL, sstep(-aa, aa, ax - 1.33)); put(hor, TEAL, band(ax, 1.265, 1.30))
    sw = 0.032 * np.sin((z - 3.1) * 9.0) + 0.10 * (z - 3.4)
    for y0, th, c in ((1.33, 0.050, CREAM), (1.415, 0.050, CORAL), (1.50, 0.050, CREAM)):
        put(ver, c, band(y - sw, y0, y0 + th))
    put(paint & (cls == 3) & (y > 1.66), CORAL, np.ones(len(P))); put(ver & (y > 1.66), CORAL, np.ones(len(P)))
    # marks: the registration on the hull aft and on the wing, the name on the pod, small stencils
    def mark(sel, text, c, hgt, axes, colour, font=FONT, px=200, slant=0.0, k=1.0):
        col[:] = mix(col, np.broadcast_to(lin(colour), col.shape), decal(D, sel, text, c, hgt, axes, font=font, px=px, slant=slant) * k)
    for sd in (1, -1):
        r = (0, 0, -1) if sd > 0 else (0, 0, 1); sel = hull & (np.sign(x) == sd) & (np.abs(N[:, 0]) > 0.3)
        mark(sel, 'SR-505', (0, -0.335, 1.12), 0.185, (r, (0, 1, 0)), INK, slant=0.12)
        s2 = nac & (np.sign(x) == sd) & (np.abs(N[:, 0]) > 0.4); mark(s2, 'Tide Runner', (0, 1.075, 0.71), 0.150, (r, (0, 1, 0)), CREAM, font=SCRIPT)
        fl = wing & (cls == 4) & top & (np.sign(x) == sd) & (ax < 2.84); mark(fl, 'NO STEP', (sd * 1.42, 0.8, float(A.wle(1.4)) + 1.13), 0.042, ((1, 0, 0), (0, 0, -1)), INK, px=96, k=0.9)
        s3 = paint & (cls == 2) & top & (np.sign(x) == sd); mark(s3, 'FOLD', (sd * 1.085, 0.8, 0.10), 0.03, ((1, 0, 0), (0, 0, -1)), CORAL, px=96)
    mark(paint & (cls == 2) & top & (x > 0), 'SR-505', (3.35, 0.9, 0.16), 0.46, ((1, 0, 0), (0, 0, -1)), TEAL, px=220)
    mark(paint & (cls == 2) & ~top & (x < 0), 'SR-505', (-3.35, 0.8, 0.10), 0.50, ((-1, 0, 0), (0, 0, -1)), TEAL, px=220)
    # composite skins: a few seams and hatches, screws only round the hatches
    pz = paint | (zone == Z['paint_white']); G = lambda sel, d, w=0.0042, k=1.0: h.__setitem__(sel, h[sel] - k * line(d[sel], w))
    fz = pz & (cls == 1)
    seam = fz & (np.abs(y - (A.CHINE_F(z) + 0.085)) < 0.02) & (z > -2.9); G(seam, y - (A.CHINE_F(z).astype(np.float32) + 0.085), 0.0036, 0.8)
    for z0 in (0.62, 2.62):
        G(fz & (np.abs(z - z0) < 0.02), z - z0, 0.0038)
    for (z0, z1, y0, y1) in ((0.76, 1.42, 0.02, 0.22), (-2.72, -2.30, -0.06, 0.04)):
        d2 = rect(z, y, z0, z1, y0, y1); s = fz & (np.abs(d2) < 0.05) & (np.abs(N[:, 0]) > 0.25); G(s, d2)
        s = s & (np.abs(d2 + 0.018) < 0.012); a = np.where(np.abs(N[:, 0]) > 0.3, z + y, z); h[s] += 0.55 * rivets(a[s], d2[s] + 0.018, 0.085, 0.006); metal[s] = np.maximum(metal[s], rivets(a[s], d2[s] + 0.018, 0.085, 0.005) > 0.45)
    d2 = rect(x, z, -0.13, 0.13, -2.72, -2.42, 0.04); s = fz & (N[:, 1] > 0.5) & (np.abs(d2) < 0.03); G(s, d2)                        # the anchor locker
    s = nac & (y > 0.92); G(s & (np.abs(z + 0.02) < 0.02), z + 0.02); G(s & (np.abs(z - 0.92) < 0.02), z - 0.92)
    dy = y - 1.0; s2 = s & (z > -0.02) & (z < 0.92) & (np.abs(dy) < 0.02); G(s2, dy); h[s2] += 0.5 * rivets(z[s2], dy[s2] - 0.013, 0.10, 0.007)
    d2 = rect(x, z, -0.09, 0.09, 0.50, 0.70, 0.03); G(nac & (N[:, 1] > 0.7) & (np.abs(d2) < 0.03), d2)
    wz = pz & (cls == 2); c = A.chord(ax).astype(np.float32)
    G(wz & (np.abs(lead - 0.115) < 0.02), lead - 0.115, 0.0034, 0.7)
    for rx in (1.9, 2.86, 3.8):
        G(wz & (np.abs(ax - rx) < 0.02), ax - rx, 0.0030, 0.55)
    for rx in (1.5, 2.4, 3.3, 4.2):                                                                                               # inspection covers under the wing
        rr = np.hypot(ax - rx, lead - 0.60); s = wz & ~top & (rr < 0.09); G(s, rr - 0.062); a = np.arctan2(lead - 0.60, ax - rx) * 0.05; h[s] += 0.5 * rivets(a[s], rr[s] - 0.05, 0.05 * 2 * math.pi / 6, 0.005)
    rr = np.hypot(ax - 1.35, lead - 0.33); s = wz & top & (rr < 0.05); G(s, rr - 0.036); s = s & (rr < 0.034); col[s] = lin((0.72, 0.73, 0.74)); metal[s] = 1; rough[s] = 0.3                                                                  # fuel caps
    tz = pz & (cls == 3)
    G(tz & ~hor & (np.abs(y - 0.42) < 0.02), y - 0.42, 0.0034, 0.7); G(tz & hor & (np.abs(z - (3.02 + 0.11 * ax) - 0.10) < 0.02), z - (3.02 + 0.11 * ax) - 0.10, 0.0034, 0.6)
    wk = zone == Z['black_plastic']; h[wk] += 1.1 * (vnoise(P[wk], 330, 5) > 0.55); rough[wk] = 0.92; col[wk] = lin((0.075, 0.08, 0.085))
    # use: a salt and weed line where it floats, spray streaks aft, a little soot behind the pod, wear on the step
    weather_common(D, col, rough, metal, seed=13, dirt=0.75)
    low = (hull | sp) & (y < -0.25); wl = -0.66 + 0.02 * z + 0.05 * (fbm(P, (3, 3, 3), 3, 17) - 0.5)
    salt = band(y, wl - 0.02, wl + 0.012, 0.012) * (0.4 + 0.6 * vnoise(P, (14, 60, 14), 19)); under = sstep(0.02, -0.12, y - wl) * (0.3 + 0.7 * fbm(P * [1, 1, 0.3], 7, 3, 23))
    put(low, (0.74, 0.74, 0.68), 0.35 * salt); put(low, (0.42, 0.43, 0.32), 0.30 * under); rough[low] += (0.20 * salt + 0.10 * under)[low]
    streak = sstep(0.60, 0.9, vnoise(P * [1, 1, 0.12], 34, 29)) * sstep(0.2, 1.6, z) * (y < 0.2); put(hull, (0.72, 0.72, 0.66), 0.16 * streak)
    s = np.zeros(len(P), np.float32)
    for sd in (1, -1):
        s += soot(P, (sd * 0.235, 0.735, 0.95), 0.045, 0.05, 0.35)
    s = np.clip(0.8 * s, 0, 0.6); put(paint, (0.07, 0.06, 0.055), s); rough += 0.25 * s
    keel = pz & (cls == 1) & (N[:, 1] < -0.4) & (edge > 0.05); scr = sstep(0.70, 0.78, vnoise(P, (18, 18, 5), 37)) * keel; put(pz, (0.55, 0.57, 0.55), 0.6 * scr); rough += 0.2 * scr
    rough[pz] = np.clip(rough[pz], 0.18, 0.55)
    return finish(D, col, rough, metal, h, ao_gain=0.9, depth=0.0040)


def synth_parts(ac, D, ctx):
    P, N, zone, edge = D['P'], D['N'], D['zone'], D['edge']; x, y, z = P[:, 0], P[:, 1], P[:, 2]
    col, rough, metal = base_tables(D, ac, CREAM); h = np.zeros(len(P), np.float32)
    r = np.hypot(x - A.HUB[0], y - A.HUB[1]); pr = z > 1.2
    b = pr & (zone == Z['blade']); col[b] = lin((0.028, 0.030, 0.033)); rough[b] = 0.38; metal[b] = 0
    b = pr & np.isin(zone, (Z['blade'], Z['alu'])) & (y > 0.05)
    for a0, a1, c in ((A.PROP_R - 0.075, 9, CORAL), (A.PROP_R - 0.12, A.PROP_R - 0.095, CREAM)):
        s = b & (r > a0) & (r < a1); col[s] = lin(c); rough[s] = 0.35; metal[s] = 0
    sp = pr & (zone == Z['paint_white']); s = sp & (np.abs(z - 1.44) < 0.012); col[s] = lin(CORAL)
    ty = zone == Z['tyre']
    for tag in ('L', 'R', 'N'):
        g = ctx.gear[tag]; a = np.asarray(g['axle'], np.float32); dx = x - a[0]; rr = np.hypot(y - a[1], z - a[2]); s = ty & (np.abs(dx) < g['W'] * 0.7) & (rr < g['R'] * 1.08)
        th = np.arctan2(z - a[2], y - a[1]); tread = s & (rr > g['R'] * 0.9)
        gr = sum(line(dx - k * g['W'], 0.005) for k in (-0.24, 0.0, 0.24)); h[tread] -= np.clip(gr, 0, 1)[tread]
        h[s & ~tread] += 0.4 * line(rr[s & ~tread] - g['R'] * 0.74, 0.004)
    hb = zone == Z['hub']; col[hb] = mix(col[hb], np.broadcast_to(lin((0.18, 0.15, 0.12)), col[hb].shape), 0.3 * (1 - D['ao'][hb]))
    weather_common(D, col, rough, metal, seed=15, dirt=1.1)
    legs = ~pr & ~ty; d = sstep(-0.75, -1.2, y) * (0.2 + 0.8 * fbm(P, 9, 3, 41)) * legs * 0.45; col[:] = mix(col, np.broadcast_to(lin((0.34, 0.29, 0.21)), col.shape), d); rough += 0.2 * d
    return finish(D, col, rough, metal, h, ao_gain=0.9, depth=0.0015)


def synth_int(ac, D, ctx):
    """the cabin: tan leather in broad quilted channels with a quiet stitch, fabrics, a crinkle finish on the panel"""
    P, N, zone = D['P'], D['N'], D['zone']; x, y, z = P[:, 0], P[:, 1], P[:, 2]
    col, rough, metal = base_tables(D, ac, (0.3, 0.3, 0.3)); h = np.zeros(len(P), np.float32)
    le = zone == Z['int_leather']; c = np.where(np.abs(N[:, 2]) > np.abs(N[:, 1]), y, z); ph = np.mod(c, 0.095) - 0.0475
    h[le] -= 1.2 * line(ph[le], 0.007); st = le & (np.abs(np.abs(ph) - 0.010) < 0.0016); col[st] = lin((0.40, 0.27, 0.17)); h[st] += 0.2
    big = fbm(P, 9, 3, 51); h[le] += 0.22 * fbm(P[le], 60, 2, 52); col[le] *= (0.88 + 0.24 * big[le])[:, None]; rough[le] += 0.12 * big[le]
    fa = np.isin(zone, (Z['int_carpet'], Z['int_fabric'], Z['int_headliner'])); n1 = vnoise(P[fa], 160, 61); h[fa] += 0.5 * n1; col[fa] *= (0.88 + 0.24 * n1)[:, None]
    pn = np.isin(zone, (Z['int_panel'], Z['int_glare'])); h[pn] += 0.3 * vnoise(P[pn], 260, 71)
    weather_common(D, col, rough, metal, seed=7, dirt=0.6)
    return finish(D, col, rough, metal, h, ao_gain=0.75, depth=0.0008)


T.SYNTH.update(ext=synth_ext, parts=synth_parts, int=synth_int)
KEYS = {}


def run(ctx, only=None):
    p = os.path.join(T.TEX, 'panel_placeholder.png')
    if bpy.data.images.get('panel_placeholder') is None and os.path.exists(p):
        bpy.data.images.load(p).name = 'panel_placeholder'
    prep('tide')
    try:
        q = bpy.context.preferences.addons['cycles'].preferences; q.compute_device_type = 'OPTIX'; q.get_devices(); [setattr(d, 'use', True) for d in q.devices]
    except Exception as e:
        print('no GPU', e)
    for key, objs in T.sets_of('tide').items():
        if only and key not in only:
            continue
        t = time.time(); T.atlas(objs)
        hide = ('Glass', 'Blades', 'Leg', 'Wheel', 'WaterRudder') if key == 'ext' else ('Glass', 'Blades', 'Leg', 'Wheel')
        cache = os.path.join(bpy.app.tempdir, key)
        # each object's padding is written over its neighbours' islands when several share an atlas: bake once with the
        # padding and once without, and keep what each texel's own object says
        B0, B1 = (T.bake('tide', key, objs, T.RES[key], local_ao=key in ('parts', 'up'), hide=hide, margin=m) for m in (10, 0))
        own = B1['D'][..., 3:4] > 0.5; D = T.unpack({p: np.where(own, B1[p], B0[p]) for p in B0})
        for kind, a, cs in zip(('base', 'orm', 'nrm'), T.SYNTH[key]('tide', D, ctx), ('sRGB', 'Non-Color', 'Non-Color')):
            T.save_image(f'tide_{key}_{kind}', a, cs)
        print('SET', key, len(objs), 'objects, coverage', round(float(D['mask'].mean()), 3), round(time.time() - t, 1), 's')
    T.drop_old_uvs('tide'); T.materials('tide')
    g = bpy.data.materials['tide.Glass']; b = next(n for n in g.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Alpha'].default_value = 0.2


def lod_target(nm, twin):
    for k, v in (('Body', 3400), ('Glass', 200), ('WingPanel', 420), ('Spinner', 90), ('Leg', 90), ('Wheel', 130), ('Blades', 130), ('WaterRudder', 20), ('Well', 16)):
        if nm.startswith(k):
            return v
    return 70


def export():
    E._lod_target = lod_target
    out = E.export_all('tide')
    for k in ('lod0', 'lod1'):
        v = E.verify(out[k]); print('EXPORT', k, v['size'], 'bytes', v['vis_tris'], 'visible', v['hidden_tris'], 'hidden', v['bbox'], [m['name'] for m in v['materials']], [(i['name'], i['bytes']) for i in v['images']])
        if k == 'lod0':
            for p, i in v['nodes'].items():
                if p.count('/') <= 2 and 'up_' not in p:
                    print('  ', p, i['world'], i['tris'], i['extras'] or '')

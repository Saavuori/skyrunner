# Sky Runner aircraft: the Jet Runner's textures, through the shared atlas, bake and image code of sr_tex.py with its own
# paint: a cream body, dark blue that starts as a thin line at the nose and swells over the intake and up the fin with a
# coral line under it, blue wings with coral tips; smooth composite skins with few seams; a quiet cabin in grey and tan.
# Also its export (sr_export.py) with its own far-copy budget.
import math, os, time
import numpy as np
import bpy
import sr_common as C
import sr_tex as T
import sr_export as E
import jet_build as A
from sr_build import Z
from sr_tex import MAT, base_tables, decal, fbm, finish, face_int, lin, line, mix, rivets, soot, sstep, vnoise, weather_common

NAVY, CREAM, CORAL, INK, DEEP = (0.090, 0.196, 0.302), (0.915, 0.900, 0.855), (0.930, 0.390, 0.215), (0.06, 0.11, 0.16), (0.055, 0.125, 0.20)
T.LIVERY['jet'] = dict(main=NAVY, belly=CREAM, pin=CORAL, letters=NAVY, under=CREAM, tips=CORAL, script=CREAM)
MAT[Z['paint_white']] = (CREAM, 0.30, 0.0)
MAT[Z['int_leather']] = ((0.50, 0.36, 0.25), 0.55, 0.0)
MAT[Z['int_plastic']] = ((0.58, 0.57, 0.545), 0.6, 0.0)
MAT[Z['int_fabric']] = ((0.13, 0.17, 0.215), 0.9, 0.0)
MAT[Z['int_carpet']] = ((0.10, 0.115, 0.135), 0.95, 0.0)
MAT[Z['int_red']] = ((0.74, 0.05, 0.04), 0.35, 0.0)
MAT[Z['int_belt']] = ((0.80, 0.30, 0.16), 0.75, 0.0)
MAT[Z['int_panel']] = ((0.095, 0.105, 0.115), 0.6, 0.0)
MAT[Z['int_glare']] = ((0.040, 0.045, 0.050), 0.88, 0.0)
MOVING = T.CONTROLS
FONT, SCRIPT = r"C:\Windows\Fonts\bahnschrift.ttf", r"C:\Windows\Fonts\segoescb.ttf"


def cls_of(name):
    n = name.split('body.', 1)[-1]
    for k, v in (('hull', 1), ('w', 2), ('hinge', 2), ('fin', 3), ('stab', 3), ('bullet', 3), ('scoop', 6)):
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


def flow(z):
    """the lower edge of the blue along the body: a line under the sill from the nose, dipping past the cabin, up into the tail"""
    return A.cr([(-3.8, -0.200), (-3.0, -0.035), (-2.2, 0.085), (-1.4, 0.115), (-0.6, 0.095), (0.2, 0.060), (1.0, 0.060), (2.0, 0.125), (3.0, 0.215), (3.8, 0.285)])(z)


def synth_ext(ac, D, ctx):
    P, N, zone, cls, edge = D['P'], D['N'], D['zone'], D['cls'], D['edge']; x, y, z = P[:, 0], P[:, 1], P[:, 2]; ax = np.abs(x)
    col, rough, metal = base_tables(D, ac, CREAM); paint = zone == Z['paint']; h = np.zeros(len(P), np.float32); aa = 0.005
    def put(sel, colour, cov): col[:] = mix(col, np.broadcast_to(lin(colour), col.shape), np.asarray(cov, np.float32) * sel)
    def band(t, a, b, s=aa): return sstep(-s, s, t - a) * sstep(-s, s, b - t)
    # the body: the blue is a thin line at the nose, as deep as the sill by the cabin, and everything above it behind
    hull = paint & np.isin(cls, (1, 7)); yb = flow(z).astype(np.float32); d = y - yb; t = np.clip((z + 3.75) / 3.4, 0, 1); w = 0.020 + 0.075 * t ** 1.6 + 3.0 * sstep(-0.35, 0.55, z)
    put(hull & (z > -3.74), NAVY, band(d, 0, w)); cw = 0.010 + 0.022 * np.sin(np.pi * np.clip((z + 3.75) / 7.4, 0, 1)); put(hull & (z > -3.74), CORAL, band(-d, 0.014, 0.014 + cw))
    put(paint & (cls == 6), NAVY, np.ones(len(P))); lip = z - (0.40 - 0.16 * (A.SC_T(0.40) - y) / 0.4); put(paint & (cls == 6), CORAL, band(lip, 0.02, 0.055)); put(paint & (cls == 6), CREAM, sstep(-aa, aa, 0.02 - lip))
    # the wing: blue above, cream under, a coral line where the tip begins and the tip itself coral
    wing = paint & ((cls == 2) | ((cls == 4) & (z < 2.0))); top = sstep(-0.08, 0.10, N[:, 1]); lead = (z - A.wle(ax)).astype(np.float32); put(wing, NAVY, top); put(wing & (lead < 0.05), NAVY, sstep(-0.35, -0.25, N[:, 1]))
    diag = ax - 0.22 * (z - 0.4); put(wing, CORAL, sstep(-aa, aa, diag - 4.26)); put(wing, CREAM, band(diag, 4.18, 4.225))
    # the tail: the fin blue with a cream wedge rising back, the tailplane coral over cream
    hor = paint & np.isin(cls, (3, 4)) & (z > 2.4) & (np.abs(y - A.STAB_Y) < 0.08) & ((ax > 0.07) | (np.abs(N[:, 1]) > 0.8)); ver = paint & np.isin(cls, (3, 4)) & (z > 2.0) & ~hor
    put(ver, NAVY, np.ones(len(P))); q = y - 0.62 * (z - 3.0); put(ver, CREAM, band(q, 0.60, 0.665)); put(ver, CORAL, band(q, 0.70, 0.73)); put(hor, CORAL, np.ones(len(P))); put(hor, CREAM, band(ax, 1.36, 1.40)); put(hor, CREAM, sstep(0.1, -0.1, N[:, 1]))
    def mark(sel, text, c, hgt, axes, colour, font=FONT, px=200, slant=0.0, k=1.0): col[:] = mix(col, np.broadcast_to(lin(colour), col.shape), decal(D, sel, text, c, hgt, axes, font=font, px=px, slant=slant) * k)
    for sd in (1, -1):
        r = (0, 0, -1) if sd > 0 else (0, 0, 1); side = (np.sign(x) == sd) & (np.abs(N[:, 0]) > 0.3)
        mark(hull & side, 'SR-618', (0, -0.055, 2.18), 0.165, (r, (0, 1, 0)), INK, slant=0.12); mark(paint & (cls == 6) & side, 'Jet Runner', (0, 0.80, 1.22), 0.130, (r, (0, 1, 0)), CREAM, font=SCRIPT)
        fl = wing & (cls == 4) & (N[:, 1] > 0.3) & (np.sign(x) == sd) & (ax < 2.74); mark(fl, 'NO STEP', (sd * 1.35, 0, 1.08), 0.045, ((1, 0, 0), (0, 0, -1)), CREAM, px=96, k=0.85)
        mark(hull & side, 'RESCUE', (0, -0.17, -1.75), 0.034, (r, (0, 1, 0)), CORAL, px=96); mark(hull & side, 'HOT', (0, 0.155, 3.47), 0.045, (r, (0, 1, 0)), CORAL, px=96)
    mark(wing & (N[:, 1] < -0.3) & (x < 0) & (cls == 2), 'SR-618', (-2.7, 0, 0.36), 0.44, ((-1, 0, 0), (0, 0, -1)), NAVY, px=220)
    # smooth skins: a few seams and hatches, screws only round the hatches
    pz = paint | (zone == Z['paint_white']); G = lambda sel, d, w=0.0040, k=1.0: h.__setitem__(sel, h[sel] - k * line(d[sel], w)); fz = pz & (cls == 1)
    for z0 in (-2.62, 0.42, 2.72, 3.52): G(fz & (np.abs(z - z0) < 0.02), z - z0, 0.0036)
    for (z0, z1, y0, y1) in ((-3.18, -2.74, -0.27, -0.12), (0.62, 1.24, -0.26, -0.02), (2.86, 3.36, -0.02, 0.16)):
        d2 = rect(z, y, z0, z1, y0, y1); s = fz & (np.abs(d2) < 0.05) & (np.abs(N[:, 0]) > 0.25); G(s, d2); s = s & (np.abs(d2 + 0.018) < 0.012); a = z + y; h[s] += 0.55 * rivets(a[s], d2[s] + 0.018, 0.085, 0.006); metal[s] = np.maximum(metal[s], rivets(a[s], d2[s] + 0.018, 0.085, 0.005) > 0.45)
    wz = pz & (cls == 2); G(wz & (np.abs(lead - 0.10) < 0.02), lead - 0.10, 0.0032, 0.7)
    for rx in (1.02, 2.72, 4.20): G(wz & (np.abs(ax - rx) < 0.02), ax - rx, 0.0030, 0.5)
    for rx in (1.7, 2.6, 3.5):
        rr = np.hypot(ax - rx, z - 0.50); s = wz & (N[:, 1] < -0.3) & (rr < 0.09); G(s, rr - 0.062); a = np.arctan2(z - 0.50, ax - rx) * 0.05; h[s] += 0.5 * rivets(a[s], rr[s] - 0.05, 0.05 * 2 * math.pi / 6, 0.005)
    rr = np.hypot(ax - 1.55, z - 0.12); s = wz & (N[:, 1] > 0.3) & (rr < 0.05); G(s, rr - 0.036); s = s & (rr < 0.034); col[s] = lin((0.72, 0.73, 0.74)); metal[s] = 1; rough[s] = 0.3      # fuel caps
    # the wheels' doors, closed lines underneath; the leading edge of the wing polished
    s = wz & (N[:, 1] < -0.2) & (z > -0.2) & (z < 0.42); d2 = rect(ax, z, 0.62, 1.20, -0.02, 0.26); G(s & (np.abs(d2) < 0.02), d2)
    s = wz & (lead < 0.05) & (diag < 4.18); k = (sstep(0.047, 0.031, lead) * s).astype(np.float32); put(s, (0.80, 0.81, 0.82), k); metal[:] = np.maximum(metal, k); rough[:] = rough * (1 - k) + 0.28 * k
    wk = zone == Z['black_plastic']; h[wk] += 1.1 * (vnoise(P[wk], 330, 5) > 0.55); rough[wk] = 0.92
    # use: heat colours on the nozzle, a little soot round it, dust low down
    weather_common(D, col, rough, metal, seed=18, dirt=0.55); e = zone == Z['exhaust']; u = np.clip((z - 3.70) / 0.24, 0, 1); hot = 0.5 + 0.5 * vnoise(P * [1, 1, 0.3], 22, 9)
    col[e] = mix(np.broadcast_to(lin((0.42, 0.40, 0.38)), col[e].shape), np.broadcast_to(lin((0.36, 0.25, 0.20)), col[e].shape), (u * hot)[e].astype(np.float32)); metal[e] = 1; rough[e] = 0.36
    inn = e & (np.hypot(x, y - 0.125) < 0.155); col[inn] = lin((0.05, 0.045, 0.04)); rough[inn] = 0.7
    s = sstep(3.35, 3.72, z) * (np.hypot(x, y - 0.125) < 0.26) * (0.4 + 0.6 * fbm(P * [1, 1, 0.3], 9, 3, 23)); put(hull, (0.13, 0.115, 0.10), 0.35 * s); rough[pz] = np.clip(rough[pz], 0.18, 0.55)
    return finish(D, col, rough, metal, h, ao_gain=0.9, depth=0.0040)


def synth_parts(ac, D, ctx):
    P, zone = D['P'], D['zone']; x, y, z = P[:, 0], P[:, 1], P[:, 2]; col, rough, metal = base_tables(D, ac, CREAM); h = np.zeros(len(P), np.float32); ty = zone == Z['tyre']
    for tag in ('L', 'R', 'N'):
        g = ctx.gear[tag]; a = np.asarray(g['axle'], np.float32); dx = x - a[0]; rr = np.hypot(y - a[1], z - a[2]); s = ty & (np.abs(dx) < g['W'] * 0.7) & (rr < g['R'] * 1.08); tread = s & (rr > g['R'] * 0.9)
        gr = sum(line(dx - k * g['W'], 0.005) for k in (-0.24, 0.0, 0.24)); h[tread] -= np.clip(gr, 0, 1)[tread]; h[s & ~tread] += 0.4 * line(rr[s & ~tread] - g['R'] * 0.74, 0.004)
    hb = zone == Z['hub']; col[hb] = mix(col[hb], np.broadcast_to(lin((0.18, 0.15, 0.12)), col[hb].shape), 0.3 * (1 - D['ao'][hb])); weather_common(D, col, rough, metal, seed=15, dirt=1.0)
    d = sstep(-0.80, -1.25, y) * (0.2 + 0.8 * fbm(P, 9, 3, 41)) * ~ty * 0.4; col[:] = mix(col, np.broadcast_to(lin((0.34, 0.29, 0.21)), col.shape), d); rough += 0.2 * d
    return finish(D, col, rough, metal, h, ao_gain=0.9, depth=0.0015)


def synth_int(ac, D, ctx):
    """the cabin: tan leather in broad quilted channels with a quiet stitch, fabrics, a crinkle finish on the panel"""
    P, N, zone = D['P'], D['N'], D['zone']; x, y, z = P[:, 0], P[:, 1], P[:, 2]
    col, rough, metal = base_tables(D, ac, (0.3, 0.3, 0.3)); h = np.zeros(len(P), np.float32)
    le = zone == Z['int_leather']; c = np.where(np.abs(N[:, 2]) > np.abs(N[:, 1]), y, z); ph = np.mod(c, 0.120) - 0.060
    h[le] -= 1.2 * line(ph[le], 0.011)
    # the walls: a light band under the sill, a coral line, a darker grey by the feet where shoes reach
    wall = (zone == Z['int_plastic']) & (y > A.FLOOR + 0.02) & (np.abs(N[:, 0]) > 0.6) & (np.abs(x) > 0.56); dn = (A.SILL(z) - y).astype(np.float32); aa = 0.004
    def put(c, k): col[:] = mix(col, np.broadcast_to(lin(c), col.shape), (k * wall).astype(np.float32))
    put((0.76, 0.735, 0.68), sstep(0.205 + aa, 0.205 - aa, dn)); put((0.42, 0.43, 0.44), sstep(0.205 - aa, 0.205 + aa, dn)); put(CORAL, sstep(0.205 - aa, 0.205 + aa, dn) * sstep(0.221 + aa, 0.221 - aa, dn)); h[wall] -= 0.5 * (line(dn - 0.205, 0.004) + line(dn - 0.221, 0.004))[wall]
    big = fbm(P, 9, 3, 51); h[le] += 0.12 * fbm(P[le], 60, 2, 52); col[le] *= (0.95 + 0.10 * big[le])[:, None]; rough[le] += 0.12 * big[le]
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
    prep('jet')
    try:
        q = bpy.context.preferences.addons['cycles'].preferences; q.compute_device_type = 'OPTIX'; q.get_devices(); [setattr(d, 'use', True) for d in q.devices]
    except Exception as e:
        print('no GPU', e)
    for key, objs in T.sets_of('jet').items():
        if only and key not in only:
            continue
        t = time.time(); T.atlas(objs)
        hide = ('Glass', 'Leg', 'Wheel'); wells = [o for o in objs if '.Well' in o.name]
        cache = os.path.join(bpy.app.tempdir, key)
        # each object's padding is written over its neighbours' islands when several share an atlas: bake once with the
        # padding and once without, and keep what each texel's own object says
        for o in wells: o.location.z -= 40      # (out of the way: closed, they would leave their shade on the belly)
        bpy.context.view_layer.update()
        B0, B1 = (T.bake('jet', key, objs, T.RES[key], local_ao=key in ('parts', 'up'), hide=hide, margin=m) for m in (10, 0))
        for o in wells: o.location.z += 40
        own = B1['D'][..., 3:4] > 0.5; D = T.unpack({p: np.where(own, B1[p], B0[p]) for p in B0})
        for kind, a, cs in zip(('base', 'orm', 'nrm'), T.SYNTH[key]('jet', D, ctx), ('sRGB', 'Non-Color', 'Non-Color')):
            T.save_image(f'jet_{key}_{kind}', a, cs)
        print('SET', key, len(objs), 'objects, coverage', round(float(D['mask'].mean()), 3), round(time.time() - t, 1), 's')
    T.drop_old_uvs('jet'); T.materials('jet')
    g = bpy.data.materials['jet.Glass']; b = next(n for n in g.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Alpha'].default_value = 0.2


def lod_target(nm, twin):
    for k, v in (('Body', 3300), ('Glass', 260), ('Flap', 60), ('Aileron', 60), ('Elevator', 110), ('Rudder', 60), ('Spoiler', 24), ('Leg', 90), ('Wheel', 130), ('Well', 14)):
        if nm.startswith(k):
            return v
    return 70


def export():
    E._lod_target = lod_target
    out = E.export_all('jet')
    for k in ('lod0', 'lod1'):
        v = E.verify(out[k]); print('EXPORT', k, v['size'], 'bytes', v['vis_tris'], 'visible', v['hidden_tris'], 'hidden', v['bbox'], [m['name'] for m in v['materials']], [(i['name'], i['bytes']) for i in v['images']])
        if k == 'lod0':
            for p, i in v['nodes'].items():
                if p.count('/') <= 2 and 'up_' not in p:
                    print('  ', p, i['world'], i['tris'], i['extras'] or '')

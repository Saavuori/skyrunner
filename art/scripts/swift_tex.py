# Sky Runner aircraft: the Swift Runner's textures, through the shared atlas, bake and image code of sr_tex.py with its own
# paint: deep green with a cream flash that starts at the spinner and runs out along the body, a thin orange line under it,
# cream wing tips, a racing number on a cream disc, flush-riveted metal skin, dark blades with orange tips. Also its export.
import math, os, time
import numpy as np
import bpy
import sr_common as C
import sr_tex as T
import sr_export as E
import swift_build as A
from sr_build import Z
from sr_tex import MAT, base_tables, decal, fbm, finish, face_int, lin, line, mix, rivets, soot, sstep, vnoise, weather_common

GREEN, CREAM, INK, ORANGE = (0.050, 0.300, 0.205), (0.945, 0.915, 0.840), (0.06, 0.09, 0.08), (0.930, 0.400, 0.080)
T.LIVERY['swift'] = dict(main=GREEN, belly=GREEN, pin=ORANGE, letters=CREAM, under=GREEN, tips=CREAM, script=CREAM)
MAT[Z['paint_white']] = (CREAM, 0.30, 0.0)
MAT[Z['decal']] = (CREAM, 0.30, 0.0)
MAT[Z['int_leather']] = ((0.430, 0.245, 0.125), 0.5, 0.0)
MAT[Z['int_plastic']] = ((0.300, 0.350, 0.315), 0.55, 0.0)     # painted metal
MAT[Z['int_tube']] = ((0.215, 0.255, 0.230), 0.42, 0.0)
MAT[Z['int_fabric']] = ((0.36, 0.31, 0.22), 0.9, 0.0)
MAT[Z['int_carpet']] = ((0.155, 0.165, 0.160), 0.7, 0.0)       # a black rubber mat
MAT[Z['int_red']] = ((0.74, 0.05, 0.04), 0.35, 0.0)
MAT[Z['int_belt']] = ((0.78, 0.33, 0.09), 0.75, 0.0)
MAT[Z['int_panel']] = ((0.105, 0.105, 0.105), 0.55, 0.0)
MAT[Z['int_glare']] = ((0.040, 0.042, 0.045), 0.88, 0.0)
MOVING = T.CONTROLS
FONT, SCRIPT = r"C:\Windows\Fonts\bahnschrift.ttf", r"C:\Windows\Fonts\segoescb.ttf"


def cls_of(name):
    n = name.split('body.', 1)[-1]
    for k, v in (('hull', 1), ('cf', 1), ('cs', 1), ('hin_', 6), ('hinge_c', 6), ('hinge', 2), ('wout', 2), ('wlo', 2), ('wroot', 2), ('wtip', 2), ('fin', 3), ('stab', 3)):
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


def synth_ext(ac, D, ctx):
    P, N, zone, cls = D['P'], D['N'], D['zone'], D['cls']; x, y, z = P[:, 0], P[:, 1], P[:, 2]; ax = np.abs(x)
    col, rough, metal = base_tables(D, ac, GREEN); paint = zone == Z['paint']; h = np.zeros(len(P), np.float32); aa = 0.004
    def put(sel, colour, cov): col[:] = mix(col, np.broadcast_to(lin(colour), col.shape), np.asarray(cov, np.float32) * sel)
    def band(t, a, b, s=aa): return sstep(-s, s, t - a) * sstep(-s, s, b - t)
    # the body: a cream flash from the spinner along the side, thinning to the tail, an orange line under it
    hull = paint & np.isin(cls, (1, 6, 7)); hi = A.cr([(-2.95, -0.015), (-2.4, -0.035), (-1.2, 0.055), (0.0, 0.110), (1.2, 0.115), (2.4, 0.160), (3.75, 0.215)])(z); lo = A.cr([(-2.95, -0.250), (-2.4, -0.195), (-1.2, -0.105), (0.0, -0.045), (1.2, 0.010), (2.4, 0.115), (3.75, 0.200)])(z)
    put(hull, CREAM, band(y, lo, hi)); put(hull, ORANGE, band(y, lo - 0.052, lo - 0.026)); glare = hull & (N[:, 1] > 0.2) & (z < -0.02) & (y > 0.12); put(glare, INK, sstep(aa, -aa, ax - 0.235 - 0.02 * z) * 0.92)      # (a dark strip on the nose, against glare)
    wing = paint & ((cls == 2) | ((cls == 4) & (z < 1.8))); top = N[:, 1] > 0.0
    put(wing, CREAM, sstep(-aa, aa, ax - 3.36)); put(wing, ORANGE, band(ax, 3.27, 3.315)); lead = (z - A.W.le(ax)).astype(np.float32)
    hor = paint & np.isin(cls, (3, 4)) & (z > 2.4) & (np.abs(y - A.STAB_Y) < 0.07) & ((ax > 0.05) | (np.abs(N[:, 1]) > 0.8)); ver = paint & np.isin(cls, (3, 4)) & (z > 2.4) & ~hor
    q = y - 0.34 * (z - 3.3); put(ver, CREAM, sstep(-aa, aa, q - 1.02)); put(ver, ORANGE, band(q, 0.965, 0.995)); put(hor, CREAM, sstep(-aa, aa, ax - 1.20)); put(hor, ORANGE, band(ax, 1.135, 1.165))
    def mark(sel, text, c, hgt, axes, colour, font=FONT, px=200, slant=0.0): col[:] = mix(col, np.broadcast_to(lin(colour), col.shape), decal(D, sel, text, c, hgt, axes, font=font, px=px, slant=slant))
    for sd in (1, -1):
        r = (0, 0, -1) if sd > 0 else (0, 0, 1); s1 = (np.sign(x) == sd) & (np.abs(N[:, 0]) > 0.3); c = (2.02, 0.105); rr = np.hypot(z - c[0], y - c[1]); put(hull & s1, INK, sstep(aa, -aa, rr - 0.232)); put(hull & s1, CREAM, sstep(aa, -aa, rr - 0.222)); mark(hull & s1, '7', (0, c[1], c[0]), 0.300, (r, (0, 1, 0)), INK, px=260)
        mark(ver & s1, 'SR-721', (0, 0.755, 3.36), 0.115, (r, (0, 1, 0)), CREAM, slant=0.12); mark(hull & s1, 'STEP', (0, -0.165, 1.32), 0.026, (r, (0, 1, 0)), CREAM, px=96)
    rr = np.hypot(x + 2.75, z - 0.22); s = wing & top; put(s, INK, sstep(aa, -aa, rr - 0.345)); put(s, CREAM, sstep(aa, -aa, rr - 0.332)); mark(s, '7', (-2.75, 0, 0.22), 0.46, ((1, 0, 0), (0, 0, -1)), INK, px=300); mark(s, 'SR-721', (2.45, 0, 0.12), 0.30, ((1, 0, 0), (0, 0, -1)), CREAM, px=220)
    s = wing & top & (ax < 0.68) & (z > 0.25) & (ax > 0.40); put(s, (0.05, 0.055, 0.05), sstep(aa, -aa, ax - 0.66) * sstep(-aa, aa, z - 0.27)); h[s] += 1.0 * (vnoise(P[s], 330, 5) > 0.55); walk = s
    # a metal skin: sheets that meet in fine lines, rows of flush rivets beside them
    G = lambda sel, d, w=0.0036, k=1.0: h.__setitem__(sel, h[sel] - k * line(d[sel], w)); bz = hull & (cls == 1); wid = A.HW(z); Y = A.WIDE(z)
    an = np.where(y > Y, np.arctan2((y - Y) / np.maximum(A.TOP(z) - Y, 0.02), ax / np.maximum(wid, 0.02)), np.arctan2((y - Y) / np.maximum(Y - A.KEEL(z), 0.02), ax / np.maximum(wid, 0.02))); arc = an * wid
    def seam(sel, d, along, step=0.034):
        s = sel & (np.abs(d) < 0.03); G(s, d)
        for e in (-0.013, 0.013): h[s] += 0.30 * rivets(along[s], d[s] - e, step, 0.0042)
    for z0 in (-1.32, -0.62, 1.42, 1.95, 2.50, 3.02): seam(bz, z - z0, arc)
    for a0 in (-0.95, 0.62): seam(bz & (z > -1.32) & ((z > 1.25) | (a0 < 0)), (an - a0) * wid, z)
    side = np.abs(N[:, 0]) > 0.2; cw = bz & (z < -1.30) & side; d = y - A.cr([(-2.95, 0.045), (-2.1, 0.115), (-1.3, 0.205)])(z); d2 = y + 0.36
    for e, dd in ((-0.024, d), (0.024, d2)):       # the cowl's joints and their fasteners
        G(cw & (np.abs(dd) < 0.02), dd, 0.0046); s = cw & (np.abs(dd - e) < 0.014); rv = rivets(z[s], dd[s] - e, 0.115, 0.0075); h[s] += 0.4 * rv; metal[s] = np.maximum(metal[s], rv > 0.45); col[s] = np.where((rv > 0.45)[:, None], lin((0.72, 0.72, 0.72)), col[s])
    wn = wing & (cls == 2) & ~walk
    for x0 in (0.92, 1.52, 2.045, 2.62, 3.18): seam(wn, ax - x0, z)
    seam(wn & (ax > 0.7), lead - 0.17, ax, 0.040); seam(wn & (ax > 0.7), z - 0.34 + 0.02 * ax, ax, 0.040)
    for y0 in (0.62, 0.92, 1.18): seam(ver & (z < A.FIN_H), y - y0, z)
    for x0 in (0.45, 0.85, 1.18): seam(hor & (z < A.STAB_H), ax - x0, z)
    s = (hor & (z > A.STAB_H)) | (ver & (z > A.FIN_H)); c = np.where(hor, ax, y); h[s] += 0.25 * (np.abs(np.mod(c[s], 0.11) - 0.055) < 0.004)
    rr = np.hypot(ax - 1.75, z + 0.10); s = wing & top & (rr < 0.06); G(s, rr - 0.040); s = s & (rr < 0.038); col[s] = lin((0.72, 0.73, 0.74)); metal[s] = 1; rough[s] = 0.3      # the fuel caps
    # use: heat on the pipes, soot behind them
    weather_common(D, col, rough, metal, seed=43, dirt=0.4); e = zone == Z['exhaust']; hot = 0.5 + 0.5 * vnoise(P, 24, 9); col[e] = mix(np.broadcast_to(lin((0.40, 0.36, 0.33)), col[e].shape), np.broadcast_to(lin((0.33, 0.21, 0.16)), col[e].shape), hot[e].astype(np.float32)); metal[e] = 1; rough[e] = 0.42
    yy = 0.030 + 0.080 * (z + 2.1); s = sstep(-2.42, -2.2, z) * sstep(0.1, -1.4, z) * sstep(0.085, 0.01, np.abs(y - yy)) * (0.35 + 0.65 * fbm(P * [1, 1, 0.25], 9, 3, 23)) * (np.abs(N[:, 0]) > 0.3); put(hull, (0.09, 0.08, 0.07), 0.42 * s)
    pz = paint | (zone == Z['paint_white']); rough[pz] = np.clip(rough[pz], 0.16, 0.6); rough[glare & (ax < 0.235 + 0.02 * z)] = 0.75; rough[walk] = 0.92
    return finish(D, col, rough, metal, h, ao_gain=0.9, depth=0.0030)


def synth_parts(ac, D, ctx):
    P, N, zone = D['P'], D['N'], D['zone']; x, y, z = P[:, 0], P[:, 1], P[:, 2]; col, rough, metal = base_tables(D, ac, GREEN); h = np.zeros(len(P), np.float32); ty = zone == Z['tyre']
    for tag in ('L', 'R', 'N'):
        g = ctx.gear[tag]; a = np.asarray(g['axle'], np.float32); dx = x - a[0]; rr = np.hypot(y - a[1], z - a[2]); s = ty & (np.abs(dx) < g['W'] * 0.7) & (rr < g['R'] * 1.08); tread = s & (rr > g['R'] * 0.9)
        gr = sum(line(dx - k * g['W'], 0.005) for k in (-0.24, 0.0, 0.24)); h[tread] -= np.clip(gr, 0, 1)[tread]; h[s & ~tread] += 0.4 * line(rr[s & ~tread] - g['R'] * 0.74, 0.004)
    hb = zone == Z['hub']; col[hb] = mix(col[hb], np.broadcast_to(lin((0.18, 0.15, 0.12)), col[hb].shape), 0.3 * (1 - D['ao'][hb]))
    # dark blades with an orange tip, an orange spinner
    b = zone == Z['blade']; rr = np.hypot(x, y - A.HUB[1]); col[b] = lin((0.075, 0.080, 0.085)); rough[b] = 0.36; metal[b] = 0
    k = (b * sstep(0.850, 0.855, rr)).astype(np.float32); col[:] = mix(col, np.broadcast_to(lin(ORANGE), col.shape), k); s = (zone == Z['paint_white']) & (z < A.N0 + 0.05); col[s] = lin(ORANGE); rough[s] = 0.2
    weather_common(D, col, rough, metal, seed=15, dirt=0.8); d = sstep(-0.95, -1.28, y) * (0.2 + 0.8 * fbm(P, 9, 3, 41)) * ~ty * 0.4; col[:] = mix(col, np.broadcast_to(lin((0.34, 0.29, 0.21)), col.shape), d); rough += 0.2 * d
    return finish(D, col, rough, metal, h, ao_gain=0.9, depth=0.0015)


def synth_int(ac, D, ctx):
    """the cockpit: painted metal between steel tubes, a ribbed rubber mat, quilted tan leather, a crinkle finish on the panel"""
    P, N, zone = D['P'], D['N'], D['zone']; x, y, z = P[:, 0], P[:, 1], P[:, 2]
    col, rough, metal = base_tables(D, ac, (0.3, 0.3, 0.3)); h = np.zeros(len(P), np.float32); big = fbm(P, 9, 3, 51)
    le = zone == Z['int_leather']; c = np.where(np.abs(N[:, 2]) > np.abs(N[:, 1]), y, z); ph = np.mod(c, 0.095) - 0.0475; seat = le & (np.abs(x) < 0.24) & (z > 0.5) & (y < 0.55)
    h[seat] -= 1.1 * line(ph[seat], 0.010); h[le] += 0.12 * fbm(P[le], 60, 2, 52); col[le] *= (0.90 + 0.22 * big[le])[:, None]; rough[le] += 0.12 * big[le]
    li = np.isin(zone, (Z['int_plastic'], Z['int_fabric'])); n1 = vnoise(P[li], 190, 61); h[li] += 0.45 * n1; col[li] *= ((0.90 + 0.10 * n1) * (0.90 + 0.18 * big[li]))[:, None]
    wd = zone == Z['int_carpet']; h[wd] += 0.8 * (np.mod(x[wd], 0.016) < 0.007)
    pn = np.isin(zone, (Z['int_panel'], Z['int_glare'])); h[pn] += 0.3 * vnoise(P[pn], 260, 71)
    weather_common(D, col, rough, metal, seed=7, dirt=0.7)
    return finish(D, col, rough, metal, h, ao_gain=0.75, depth=0.0008)


T.SYNTH.update(ext=synth_ext, parts=synth_parts, int=synth_int)
KEYS = {}


def run(ctx, only=None):
    p = os.path.join(T.TEX, 'panel_placeholder.png')
    if bpy.data.images.get('panel_placeholder') is None and os.path.exists(p):
        bpy.data.images.load(p).name = 'panel_placeholder'
    prep('swift')
    try:
        q = bpy.context.preferences.addons['cycles'].preferences; q.compute_device_type = 'OPTIX'; q.get_devices(); [setattr(d, 'use', True) for d in q.devices]
    except Exception as e:
        print('no GPU', e)
    for key, objs in T.sets_of('swift').items():
        if only and key not in only:
            continue
        t = time.time(); T.atlas(objs)
        hide = ('Glass', 'Leg', 'Wheel', 'Blades', 'Spinner'); wells = [o for o in objs if '.Well' in o.name]
        cache = os.path.join(bpy.app.tempdir, key)
        # each object's padding is written over its neighbours' islands when several share an atlas: bake once with the
        # padding and once without, and keep what each texel's own object says
        for o in wells: o.location.z -= 40      # (out of the way: closed, they would leave their shade on the belly)
        bpy.context.view_layer.update()
        B0, B1 = (T.bake('swift', key, objs, T.RES[key], local_ao=key in ('parts', 'up'), hide=hide, margin=m) for m in (10, 0))
        for o in wells: o.location.z += 40
        own = B1['D'][..., 3:4] > 0.5; D = T.unpack({p: np.where(own, B1[p], B0[p]) for p in B0})
        for kind, a, cs in zip(('base', 'orm', 'nrm'), T.SYNTH[key]('swift', D, ctx), ('sRGB', 'Non-Color', 'Non-Color')):
            T.save_image(f'swift_{key}_{kind}', a, cs)
        print('SET', key, len(objs), 'objects, coverage', round(float(D['mask'].mean()), 3), round(time.time() - t, 1), 's')
    T.drop_old_uvs('swift'); T.materials('swift')
    g = bpy.data.materials['swift.Glass']; b = next(n for n in g.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Alpha'].default_value = 0.14


def lod_target(nm, twin):
    for k, v in (('Body', 3600), ('Glass', 160), ('Flap', 40), ('Aileron', 44), ('Elevator', 110), ('Rudder', 60), ('Spoiler', 14), ('Leg', 110), ('Well', 14), ('Wheel', 90), ('Blades', 110), ('Spinner', 80)):
        if nm.startswith(k):
            return v
    return 70


def lod_strip(me):
    """the far copy goes without the name's letters"""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); k = bm.faces.layers.int.get('zone')
    if k is not None:
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[k] == Z['decal']], context='FACES'); bm.to_mesh(me)
    bm.free()


def export():
    E._lod_target = lod_target; E._lod_strip = lod_strip
    out = E.export_all('swift')
    for k in ('lod0', 'lod1'):
        v = E.verify(out[k]); print('EXPORT', k, v['size'], 'bytes', v['vis_tris'], 'visible', v['hidden_tris'], 'hidden', v['bbox'], [m['name'] for m in v['materials']], [(i['name'], i['bytes']) for i in v['images']])
        if k == 'lod0':
            for p, i in v['nodes'].items():
                if p.count('/') <= 2 and 'up_' not in p:
                    print('  ', p, i['world'], i['tris'], i['extras'] or '')

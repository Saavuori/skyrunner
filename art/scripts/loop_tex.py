# Sky Runner aircraft: the Loop Runner's textures, through the shared atlas, bake and image code of sr_tex.py with its own
# paint: a red body with a cream stripe, cream wings with red bands above and red bars below (which way up it is must show at
# a glance), painted fabric over ribs and stringers behind a metal cowl, a laminated wooden propeller; inside bare linen,
# steel tubes and brown leather. Also its export (sr_export.py) with its own far-copy budget.
import math, os, time
import numpy as np
import bpy
import sr_common as C
import sr_tex as T
import sr_export as E
import loop_build as A
from sr_build import Z
from sr_tex import MAT, base_tables, decal, fbm, finish, face_int, lin, line, mix, rivets, soot, sstep, vnoise, weather_common

RED, CREAM, INK = (0.700, 0.130, 0.105), (0.945, 0.905, 0.815), (0.13, 0.10, 0.09)
T.LIVERY['loop'] = dict(main=RED, belly=RED, pin=CREAM, letters=CREAM, under=CREAM, tips=RED, script=CREAM)
MAT[Z['paint_white']] = (CREAM, 0.30, 0.0)
MAT[Z['decal']] = (CREAM, 0.30, 0.0)
MAT[Z['int_leather']] = ((0.335, 0.185, 0.105), 0.5, 0.0)
MAT[Z['int_plastic']] = ((0.74, 0.675, 0.545), 0.8, 0.0)       # the linen's inner side, doped
MAT[Z['int_tube']] = ((0.36, 0.43, 0.38), 0.42, 0.0)
MAT[Z['int_fabric']] = ((0.36, 0.31, 0.22), 0.9, 0.0)
MAT[Z['int_carpet']] = ((0.60, 0.43, 0.27), 0.55, 0.0)         # plywood
MAT[Z['int_red']] = ((0.74, 0.05, 0.04), 0.35, 0.0)
MAT[Z['int_belt']] = ((0.83, 0.57, 0.17), 0.75, 0.0)
MAT[Z['int_panel']] = ((0.105, 0.105, 0.105), 0.55, 0.0)
MAT[Z['int_glare']] = ((0.040, 0.042, 0.045), 0.88, 0.0)
MOVING = T.CONTROLS
FONT, SCRIPT = r"C:\Windows\Fonts\bahnschrift.ttf", r"C:\Windows\Fonts\segoescb.ttf"
RIB = 0.262


def cls_of(name):
    n = name.split('body.', 1)[-1]
    for k, v in (('hull', 1), ('hin_', 6), ('hinge', 2), ('wup', 2), ('wlo', 2), ('wroot', 2), ('wtip', 2), ('fin', 3), ('stab', 3)):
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
    col, rough, metal = base_tables(D, ac, RED); paint = zone == Z['paint']; h = np.zeros(len(P), np.float32); aa = 0.004; one = np.ones(len(P), np.float32)
    def put(sel, colour, cov): col[:] = mix(col, np.broadcast_to(lin(colour), col.shape), np.asarray(cov, np.float32) * sel)
    def band(t, a, b, s=aa): return sstep(-s, s, t - a) * sstep(-s, s, b - t)
    # the body: a cream stripe, full by the cockpit and drawn out to the tail, a thin line under it
    hull = paint & np.isin(cls, (1, 7)); hi = A.cr([(-1.2, 0.030), (-0.4, 0.075), (0.5, 0.105), (1.6, 0.115), (2.5, 0.140), (3.13, 0.150)])(z); lo = A.cr([(-1.2, 0.010), (-0.4, -0.115), (0.4, -0.155), (1.2, -0.095), (2.2, 0.045), (3.13, 0.135)])(z)
    side = np.abs(N[:, 0]) > 0.2; put(hull & (z > -1.10), CREAM, band(y, lo, hi)); put(hull & (z > -1.10), CREAM, band(y, lo - 0.040, lo - 0.022))
    # the wings: cream above with one red band and red tips to the lower wing; below, red bars all along
    wing = paint & ((cls == 2) | ((cls == 4) & (z < 1.6))); up = y > 1.1; top = N[:, 1] > 0.0; put(wing, CREAM, one)
    put(wing & top, RED, band(ax, 1.20, 1.75)); put(wing & top, RED, band(ax, 1.80, 1.822)); put(wing & top, RED, band(ax, 1.128, 1.15)); put(wing & ~up & top, RED, sstep(-aa, aa, ax - 2.64))
    ph = np.mod(ax - 0.92, 0.62); put(wing & ~top & (ax > 0.92), RED, band(ph, 0.0, 0.31)); lead = (z - np.where(up, A.UP.le(ax), A.LO.le(ax))).astype(np.float32); put(wing & (lead < 0.02) & (ax > 1.20) & (ax < 1.75), RED, one)
    # the tail: the fin and the rudder red with two cream bars, the tailplane cream with red tips
    hor = paint & np.isin(cls, (3, 4)) & (z > 2.0) & (np.abs(y - A.STAB_Y) < 0.06) & ((ax > 0.045) | (np.abs(N[:, 1]) > 0.8)); ver = paint & np.isin(cls, (3, 4)) & (z > 2.0) & ~hor
    q = y - 0.30 * (z - 3.0); put(ver, CREAM, band(q, 0.80, 0.865)); put(ver, CREAM, band(q, 0.90, 0.925)); put(hor, CREAM, one); put(hor, RED, sstep(-aa, aa, ax - 1.02)); put(hor, RED, band(ax, 0.955, 0.985))
    def mark(sel, text, c, hgt, axes, colour, font=FONT, px=200, slant=0.0, k=1.0): col[:] = mix(col, np.broadcast_to(lin(colour), col.shape), decal(D, sel, text, c, hgt, axes, font=font, px=px, slant=slant) * k)
    for sd in (1, -1):
        r = (0, 0, -1) if sd > 0 else (0, 0, 1); s1 = (np.sign(x) == sd) & (np.abs(N[:, 0]) > 0.3)
        mark(ver & s1, 'SR-415', (0, 0.545, 3.02), 0.150, (r, (0, 1, 0)), CREAM, slant=0.12);   # (the name is geometry: loop_build.py build_name)
        mark(hull & s1, 'STEP', (0, -0.115, 1.05), 0.026, (r, (0, 1, 0)), INK, px=96)
    mark(wing & up & top, 'SR-415', (2.42, 0, -0.18), 0.40, ((1, 0, 0), (0, 0, -1)), RED, px=220); mark(wing & ~up & ~top & (cls == 2), 'SR-415', (0.0, 0, 9.0), 0.4, ((1, 0, 0), (0, 0, -1)), RED)
    # the black strip on the lower wing's root where one climbs in
    s = wing & ~up & top & (ax < 0.64) & (z > 0.05); put(s, (0.06, 0.06, 0.06), sstep(aa, -aa, ax - 0.62) * sstep(-aa, aa, z - 0.07)); s = s & (ax < 0.62); h[s] += 1.0 * (vnoise(P[s], 330, 5) > 0.55); rough[s] = 0.92; walk = s
    # fabric over ribs: a tape with its stitches on each, the cloth a little hollow between them; smooth ply round the leading edge
    ph = np.mod(ax + RIB / 2, RIB) - RIB / 2; cloth = wing & (lead > 0.13) & ~walk; tape = sstep(0.0165, 0.0135, np.abs(ph)); h[cloth] += (0.40 * tape - 1.5 * (1 - (2 * np.abs(ph) / RIB - 1) ** 2) * 0.55 + 0.35 * tape * (np.abs(np.mod(z, 0.050) - 0.025) < 0.0045) * (np.abs(ph) < 0.004))[cloth]
    s = wing & (np.abs(lead - 0.13) < 0.02); h[s] += 0.35 * sstep(0.013, 0.010, np.abs(lead[s] - 0.13))
    ph = np.mod(np.where(hor, ax, y) + 0.09, 0.18) - 0.09; s = hor | (ver & (y > 0.34)); tape = sstep(0.0125, 0.010, np.abs(ph)); h[s] += (0.35 * tape - 0.7 * (1 - (np.abs(ph) / 0.09 - 1) ** 2))[s]
    G = lambda sel, d, w=0.0040, k=1.0: h.__setitem__(sel, h[sel] - k * line(d[sel], w)); bz = hull & (cls == 1)
    W, Y, S = A.HW(z), A.WIDE(z), A.SILL(z); an = np.where(y > Y, np.arctan2((y - Y) / np.maximum(A.TOP(z) - Y, 0.02), ax / np.maximum(W, 0.02)), np.arctan2((y - Y) / np.maximum(Y - A.KEEL(z), 0.02), ax / np.maximum(W, 0.02)))
    pa = np.mod(an + 0.16, 0.32) - 0.16; aft = bz & (z > -1.08); st = np.abs(pa) * np.maximum(W, 0.05); fade = sstep(-1.08, -0.95, z); h[aft] += ((0.9 * np.clip(1 - st / (0.16 * np.maximum(W, 0.05)), 0, 1) ** 1.5 - 0.45) * fade)[aft]
    for z0 in (0.20, 1.44, 2.45): s = aft & (np.abs(z - z0) < 0.02); h[s] += 0.35 * sstep(0.016, 0.013, np.abs(z[s] - z0))
    # the metal cowl: its seams, screws beside them, a hinge along the top, rows of louvres
    cw = bz & (z < -1.05); G(bz & (np.abs(z + 1.10) < 0.02), z + 1.10, 0.0050); arc = an * W
    for z0 in (-1.125, -1.075): s = bz & (np.abs(z - z0) < 0.012) & (np.abs(z + 1.10) < 0.05); rv = rivets(arc[s], z[s] - z0, 0.075, 0.0065); h[s] += 0.5 * rv; metal[s] = np.maximum(metal[s], rv > 0.45); col[s] = np.where((rv > 0.45)[:, None], lin((0.72, 0.72, 0.72)), col[s])
    dy = y - A.cr([(-1.93, 0.02), (-1.10, 0.02)])(z); G(cw & (np.abs(dy) < 0.02) & side & (z > -1.80), dy, 0.0038); s = cw & (np.abs(dy + 0.022) < 0.012) & side & (z > -1.80); rv = rivets(z[s], dy[s] + 0.022, 0.085, 0.006); h[s] += 0.5 * rv; metal[s] = np.maximum(metal[s], rv > 0.45); col[s] = np.where((rv > 0.45)[:, None], lin((0.72, 0.72, 0.72)), col[s])
    for y0 in (-0.24,):
        s = cw & side & (np.abs(y - y0) < 0.075) & (z > -1.56) & (z < -1.18); u = np.mod(z + 1.56, 0.047) / 0.047; e = sstep(0.070, 0.060, np.abs(y - y0)); h[s] += (1.6 * e * u ** 1.6)[s]; col[s] *= (1 - 0.75 * e * (u < 0.13))[s][:, None].astype(np.float32)
    rr = np.hypot(x, z + 0.55); s = bz & (N[:, 1] > 0.5) & (rr < 0.05); G(s, rr - 0.036); s = s & (rr < 0.034); col[s] = lin((0.72, 0.73, 0.74)); metal[s] = 1; rough[s] = 0.3      # the fuel cap
    # use: oil and soot along the belly from the exhausts, heat on the pipes
    weather_common(D, col, rough, metal, seed=41, dirt=0.6); e = zone == Z['exhaust']; hot = 0.5 + 0.5 * vnoise(P * [1, 1, 1], 24, 9); u = np.clip((z + 1.45) / 0.45, 0, 1)
    col[e] = mix(np.broadcast_to(lin((0.42, 0.38, 0.35)), col[e].shape), np.broadcast_to(lin((0.33, 0.21, 0.16)), col[e].shape), (u * hot)[e].astype(np.float32)); metal[e] = 1; rough[e] = 0.42
    s = sstep(-1.05, -0.85, z) * sstep(1.3, -0.4, z) * sstep(0.14, 0.02, np.abs(ax - 0.33)) * sstep(-0.42, -0.54, y) * (0.35 + 0.65 * fbm(P * [1, 1, 0.3], 9, 3, 23)); put(hull | (wing & ~up & ~top), (0.09, 0.075, 0.065), 0.45 * s); pz = paint | (zone == Z['paint_white']); rough[pz] = np.clip(rough[pz], 0.22, 0.6); rough[walk] = 0.92
    return finish(D, col, rough, metal, h, ao_gain=0.9, depth=0.0040)


def synth_parts(ac, D, ctx):
    P, N, zone = D['P'], D['N'], D['zone']; x, y, z = P[:, 0], P[:, 1], P[:, 2]; col, rough, metal = base_tables(D, ac, RED); h = np.zeros(len(P), np.float32); ty = zone == Z['tyre']; sp = zone == Z['paint']
    for tag in ('L', 'R', 'N'):
        g = ctx.gear[tag]; a = np.asarray(g['axle'], np.float32); dx = x - a[0]; rr = np.hypot(y - a[1], z - a[2]); s = ty & (np.abs(dx) < g['W'] * 0.7) & (rr < g['R'] * 1.08); tread = s & (rr > g['R'] * 0.9)
        gr = sum(line(dx - k * g['W'], 0.005) for k in (-0.24, 0.0, 0.24)); h[tread] -= np.clip(gr, 0, 1)[tread]; h[s & ~tread] += 0.4 * line(rr[s & ~tread] - g['R'] * 0.74, 0.004)
        s = sp & (np.abs(dx) < 0.13) & (np.abs(z - a[2]) < 0.6) & (y < -0.8); k = (sstep(0.030, 0.034, y - a[1]) * sstep(0.062, 0.058, y - a[1]) * s).astype(np.float32); col[:] = mix(col, np.broadcast_to(lin(CREAM), col.shape), k); s = s & (np.abs(y - a[1] - 0.010) < 0.012); h[s] -= 0.7 * line(y[s] - a[1] - 0.010, 0.0035)
    hb = zone == Z['hub']; col[hb] = mix(col[hb], np.broadcast_to(lin((0.18, 0.15, 0.12)), col[hb].shape), 0.3 * (1 - D['ao'][hb]))
    # the propeller: laminations of light and dark wood under varnish, a cream band and a red tip
    b = zone == Z['blade']; dz = z - A.HUB[2]; rr = np.hypot(x, y - A.HUB[1]); lam = np.mod(np.floor((dz + 0.2 + 0.05 * rr) / 0.0125), 2); gn = fbm(P * [1, 1, 6], 26, 3, 77)
    col[b] = (mix(np.broadcast_to(lin((0.60, 0.36, 0.17)), col.shape), np.broadcast_to(lin((0.42, 0.215, 0.095)), col.shape), lam.astype(np.float32)) * (0.75 + 0.5 * gn)[:, None])[b]; rough[b] = 0.24; metal[b] = 0
    k = (b * sstep(0.755, 0.760, rr)).astype(np.float32); col[:] = mix(col, np.broadcast_to(lin(CREAM), col.shape), k); k = (b * sstep(0.812, 0.817, rr)).astype(np.float32); col[:] = mix(col, np.broadcast_to(lin(RED), col.shape), k)
    weather_common(D, col, rough, metal, seed=15, dirt=0.8); d = sstep(-0.95, -1.28, y) * (0.2 + 0.8 * fbm(P, 9, 3, 41)) * ~ty * 0.4; col[:] = mix(col, np.broadcast_to(lin((0.34, 0.29, 0.21)), col.shape), d); rough += 0.2 * d
    return finish(D, col, rough, metal, h, ao_gain=0.9, depth=0.0015)


def synth_int(ac, D, ctx):
    """the cockpit: doped linen between steel tubes, a plywood floor, quilted leather, a crinkle finish on the panel"""
    P, N, zone = D['P'], D['N'], D['zone']; x, y, z = P[:, 0], P[:, 1], P[:, 2]
    col, rough, metal = base_tables(D, ac, (0.3, 0.3, 0.3)); h = np.zeros(len(P), np.float32); big = fbm(P, 9, 3, 51)
    le = zone == Z['int_leather']; c = np.where(np.abs(N[:, 2]) > np.abs(N[:, 1]), y, z); ph = np.mod(c, 0.095) - 0.0475; seat = le & (np.abs(x) < 0.24) & (z > 0.5) & (y < 0.55)
    h[seat] -= 1.1 * line(ph[seat], 0.010); h[le] += 0.12 * fbm(P[le], 60, 2, 52); col[le] *= (0.90 + 0.22 * big[le])[:, None]; rough[le] += 0.12 * big[le]
    li = np.isin(zone, (Z['int_plastic'], Z['int_fabric'])); n1 = vnoise(P[li], 190, 61); h[li] += 0.45 * n1; col[li] *= ((0.90 + 0.10 * n1) * (0.90 + 0.18 * big[li]))[:, None]
    wd = zone == Z['int_carpet']; gr = fbm(P * [9, 1, 1], 14, 4, 71); col[wd] *= (0.72 + 0.5 * gr[wd])[:, None]; h[wd] += 0.2 * gr[wd]
    pn = np.isin(zone, (Z['int_panel'], Z['int_glare'])); h[pn] += 0.3 * vnoise(P[pn], 260, 71)
    weather_common(D, col, rough, metal, seed=7, dirt=0.7)
    return finish(D, col, rough, metal, h, ao_gain=0.75, depth=0.0008)


T.SYNTH.update(ext=synth_ext, parts=synth_parts, int=synth_int)
KEYS = {}


def run(ctx, only=None):
    p = os.path.join(T.TEX, 'panel_placeholder.png')
    if bpy.data.images.get('panel_placeholder') is None and os.path.exists(p):
        bpy.data.images.load(p).name = 'panel_placeholder'
    prep('loop')
    try:
        q = bpy.context.preferences.addons['cycles'].preferences; q.compute_device_type = 'OPTIX'; q.get_devices(); [setattr(d, 'use', True) for d in q.devices]
    except Exception as e:
        print('no GPU', e)
    for key, objs in T.sets_of('loop').items():
        if only and key not in only:
            continue
        t = time.time(); T.atlas(objs)
        hide = ('Glass', 'Leg', 'Wheel', 'Blades', 'Spinner'); wells = [o for o in objs if '.Well' in o.name]
        cache = os.path.join(bpy.app.tempdir, key)
        # each object's padding is written over its neighbours' islands when several share an atlas: bake once with the
        # padding and once without, and keep what each texel's own object says
        for o in wells: o.location.z -= 40      # (out of the way: closed, they would leave their shade on the belly)
        bpy.context.view_layer.update()
        B0, B1 = (T.bake('loop', key, objs, T.RES[key], local_ao=key in ('parts', 'up'), hide=hide, margin=m) for m in (10, 0))
        for o in wells: o.location.z += 40
        own = B1['D'][..., 3:4] > 0.5; D = T.unpack({p: np.where(own, B1[p], B0[p]) for p in B0})
        for kind, a, cs in zip(('base', 'orm', 'nrm'), T.SYNTH[key]('loop', D, ctx), ('sRGB', 'Non-Color', 'Non-Color')):
            T.save_image(f'loop_{key}_{kind}', a, cs)
        print('SET', key, len(objs), 'objects, coverage', round(float(D['mask'].mean()), 3), round(time.time() - t, 1), 's')
    T.drop_old_uvs('loop'); T.materials('loop')
    g = bpy.data.materials['loop.Glass']; b = next(n for n in g.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Alpha'].default_value = 0.16


def lod_target(nm, twin):
    for k, v in (('Body', 3600), ('Glass', 60), ('Flap', 40), ('Aileron', 44), ('Elevator', 110), ('Rudder', 60), ('Spoiler', 14), ('Leg', 170), ('Wheel', 90), ('Blades', 110), ('Spinner', 80)):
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
    out = E.export_all('loop')
    for k in ('lod0', 'lod1'):
        v = E.verify(out[k]); print('EXPORT', k, v['size'], 'bytes', v['vis_tris'], 'visible', v['hidden_tris'], 'hidden', v['bbox'], [m['name'] for m in v['materials']], [(i['name'], i['bytes']) for i in v['images']])
        if k == 'lod0':
            for p, i in v['nodes'].items():
                if p.count('/') <= 2 and 'up_' not in p:
                    print('  ', p, i['world'], i['tris'], i['extras'] or '')

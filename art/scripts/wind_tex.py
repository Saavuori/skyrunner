# Sky Runner aircraft: the Wind Runner's textures, through the shared atlas, bake and image code of sr_tex.py with its own
# paint: glossy white, petrol blue from below that rises to take the whole boom and fin, an amber line along it, blue wing
# tips, a smooth moulded skin with hardly a joint, white blades with amber tips; inside light grey and blue. Also its export.
import math, os, time
import numpy as np
import bpy
import sr_common as C
import sr_tex as T
import sr_export as E
import wind_build as A
from sr_build import Z
from sr_tex import MAT, base_tables, decal, fbm, finish, face_int, lin, line, mix, rivets, soot, sstep, vnoise, weather_common

BLUE, WHITE, INK, AMBER = (0.045, 0.285, 0.375), (0.945, 0.940, 0.915), (0.07, 0.08, 0.09), (0.960, 0.590, 0.110)
T.LIVERY['wind'] = dict(main=WHITE, belly=BLUE, pin=AMBER, letters=BLUE, under=WHITE, tips=BLUE, script=BLUE)
MAT[Z['paint_white']] = (WHITE, 0.30, 0.0)
MAT[Z['decal']] = (BLUE, 0.30, 0.0)
MAT[Z['int_leather']] = ((0.135, 0.250, 0.300), 0.55, 0.0)
MAT[Z['int_plastic']] = ((0.640, 0.640, 0.620), 0.70, 0.0)     # light grey lining
MAT[Z['int_tube']] = ((0.480, 0.490, 0.490), 0.45, 0.0)
MAT[Z['int_fabric']] = ((0.36, 0.31, 0.22), 0.9, 0.0)
MAT[Z['int_carpet']] = ((0.155, 0.165, 0.160), 0.7, 0.0)       # a black rubber mat
MAT[Z['int_red']] = ((0.74, 0.05, 0.04), 0.35, 0.0)
MAT[Z['int_belt']] = ((0.88, 0.56, 0.12), 0.75, 0.0)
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
    col, rough, metal = base_tables(D, ac, WHITE); paint = zone == Z['paint']; h = np.zeros(len(P), np.float32); aa = 0.004
    def put(sel, colour, cov): col[:] = mix(col, np.broadcast_to(lin(colour), col.shape), np.asarray(cov, np.float32) * sel)
    def band(t, a, b, s=aa): return sstep(-s, s, t - a) * sstep(-s, s, b - t)
    # the body: petrol blue from below, a line that rises along the body until the whole boom and the fin are blue; amber along it
    hull = paint & np.isin(cls, (1, 6, 7)); e = A.cr([(-2.35, -0.235), (-1.6, -0.275), (-0.6, -0.265), (0.3, -0.190), (1.0, -0.040), (1.7, 0.170), (2.4, 0.345), (4.2, 0.60)])(z)
    put(hull, BLUE, sstep(aa, -aa, y - e)); put(hull, AMBER, band(y, e + 0.022, e + 0.046)); glare = hull & (N[:, 1] > 0.2) & (z < -0.66) & (y > 0.05); put(glare, INK, sstep(aa, -aa, ax - 0.16 - 0.10 * (z + 2.3)) * 0.92)      # (a dark strip on the nose, against glare)
    wing = paint & ((cls == 2) | ((cls == 4) & (z < 1.8))); top = N[:, 1] > 0.0; q = ax + 0.35 * z
    put(wing, BLUE, sstep(-aa, aa, q - 7.45)); put(wing, AMBER, band(q, 7.34, 7.40)); put(wing & top, BLUE, sstep(aa, -aa, ax - 0.92 + 0.30 * (z - 0.25)) * sstep(-aa, aa, ax - 0.86 + 0.30 * (z - 0.25)))
    hor = paint & np.isin(cls, (3, 4)) & (z > 2.4) & (np.abs(y - A.STAB_Y) < 0.055) & ((ax > 0.05) | (np.abs(N[:, 1]) > 0.8)); ver = paint & np.isin(cls, (3, 4)) & (z > 2.4) & ~hor
    put(ver, BLUE, np.ones(len(P), np.float32)); q = y - 0.45 * (z - 3.7); put(ver, WHITE, sstep(-aa, aa, q - 1.18)); put(ver, AMBER, band(q, 1.115, 1.150)); put(hor, BLUE, sstep(-aa, aa, ax - 1.30)); put(hor, AMBER, band(ax, 1.235, 1.265))
    def mark(sel, text, c, hgt, axes, colour, font=FONT, px=200, slant=0.0): col[:] = mix(col, np.broadcast_to(lin(colour), col.shape), decal(D, sel, text, c, hgt, axes, font=font, px=px, slant=slant))
    for sd in (1, -1):
        r = (0, 0, -1) if sd > 0 else (0, 0, 1); s1 = (np.sign(x) == sd) & (np.abs(N[:, 0]) > 0.3); mark(ver & s1, 'SR-834', (0, 0.72, 3.78), 0.105, (r, (0, 1, 0)), WHITE, slant=0.12)
    mark(wing & top, 'SR-834', (2.9, 0, 0.13), 0.26, ((1, 0, 0), (0, 0, -1)), BLUE, px=220); mark(wing & ~top, 'SR-834', (-2.9, 0, 0.16), 0.34, ((-1, 0, 0), (0, 0, -1)), BLUE, px=220)
    s = wing & top & (ax < 0.82) & (z > 0.10) & (ax > 0.46) & (z < 0.62); put(s, (0.10, 0.11, 0.115), sstep(aa, -aa, ax - 0.80) * sstep(-aa, aa, z - 0.12) * sstep(aa, -aa, z - 0.60)); h[s] += 1.0 * (vnoise(P[s], 330, 5) > 0.55); walk = s
    # a smooth moulded skin: only the joints of its few parts, the cowl's screws, tape over the wing's joints
    G = lambda sel, d, w=0.0032, k=1.0: h.__setitem__(sel, h[sel] - k * line(d[sel], w)); bz = hull & (cls == 1)
    G(bz & (np.abs(z + 1.12) < 0.02), z + 1.12, 0.0042); side = np.abs(N[:, 0]) > 0.2; cw = bz & (z < -1.12) & side; d = y - A.cr([(-2.35, -0.080), (-1.8, -0.035), (-1.1, 0.03)])(z); G(cw & (np.abs(d) < 0.02), d, 0.0042)
    for u, c, sel in ((d + 0.022, z, cw), (z + 1.142, y, bz)):
        s = sel & (np.abs(u) < 0.012); rv = rivets(c[s], u[s], 0.130, 0.0065); h[s] += 0.4 * rv; metal[s] = np.maximum(metal[s], rv > 0.45); col[s] = np.where((rv > 0.45)[:, None], lin((0.72, 0.72, 0.72)), col[s])
    G(bz & (np.abs(z - 2.62) < 0.02), z - 2.62, 0.0036); wn = wing & (cls == 2) & ~walk; G(wn & (np.abs(ax - 4.232) < 0.02), ax - 4.232, 0.0036); s = wn & (np.abs(ax - 4.232) < 0.022); h[s] += 0.25
    lead = (z - A.W.le(ax)).astype(np.float32); s = wing & top & (np.abs(lead - 0.33 * (A.W.te(ax) - A.W.le(ax))) < 0.0045) & (ax > 0.95); h[s] += 0.8      # (a thin zigzag tape on the back)
    rr = np.hypot(ax - 1.12, z - 0.02); s = wing & top & (rr < 0.05); G(s, rr - 0.032); s = s & (rr < 0.030); col[s] = lin((0.72, 0.73, 0.74)); metal[s] = 1; rough[s] = 0.3      # the fuel caps
    weather_common(D, col, rough, metal, seed=43, dirt=0.22); e = zone == Z['exhaust']; hot = 0.5 + 0.5 * vnoise(P, 24, 9); col[e] = mix(np.broadcast_to(lin((0.40, 0.36, 0.33)), col[e].shape), np.broadcast_to(lin((0.33, 0.21, 0.16)), col[e].shape), hot[e].astype(np.float32)); metal[e] = 1; rough[e] = 0.42
    s = sstep(-1.24, -1.12, z) * sstep(0.35, -1.1, z) * sstep(0.075, 0.01, np.abs(x - 0.20)) * (N[:, 1] < -0.3); put(hull, (0.09, 0.08, 0.07), 0.35 * s)
    pz = paint | (zone == Z['paint_white']); rough[pz] = np.clip(rough[pz], 0.12, 0.6); rough[glare & (ax < 0.16 + 0.10 * (z + 2.3))] = 0.75; rough[walk] = 0.92
    return finish(D, col, rough, metal, h, ao_gain=0.9, depth=0.0024)


def synth_parts(ac, D, ctx):
    P, N, zone = D['P'], D['N'], D['zone']; x, y, z = P[:, 0], P[:, 1], P[:, 2]; col, rough, metal = base_tables(D, ac, BLUE); h = np.zeros(len(P), np.float32); ty = zone == Z['tyre']
    for tag in ('L', 'R', 'N'):
        g = ctx.gear[tag]; a = np.asarray(g['axle'], np.float32); dx = x - a[0]; rr = np.hypot(y - a[1], z - a[2]); s = ty & (np.abs(dx) < g['W'] * 0.7) & (rr < g['R'] * 1.08); tread = s & (rr > g['R'] * 0.9)
        gr = sum(line(dx - k * g['W'], 0.005) for k in (-0.24, 0.0, 0.24)); h[tread] -= np.clip(gr, 0, 1)[tread]; h[s & ~tread] += 0.4 * line(rr[s & ~tread] - g['R'] * 0.74, 0.004)
    hb = zone == Z['hub']; col[hb] = mix(col[hb], np.broadcast_to(lin((0.18, 0.15, 0.12)), col[hb].shape), 0.3 * (1 - D['ao'][hb]))
    # white blades with an amber tip, an amber spinner (the blades are laid level, along x)
    b = zone == Z['blade']; rr = np.hypot(x, y - A.HUB[1]); col[b] = lin((0.90, 0.90, 0.88)); rough[b] = 0.28; metal[b] = 0
    k = (b * sstep(0.800, 0.805, rr)).astype(np.float32); col[:] = mix(col, np.broadcast_to(lin(AMBER), col.shape), k); s = (zone == Z['paint_white']) & (z < A.N0 + 0.05); col[s] = lin(AMBER); rough[s] = 0.2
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
    prep('wind')
    try:
        q = bpy.context.preferences.addons['cycles'].preferences; q.compute_device_type = 'OPTIX'; q.get_devices(); [setattr(d, 'use', True) for d in q.devices]
    except Exception as e:
        print('no GPU', e)
    for key, objs in T.sets_of('wind').items():
        if only and key not in only:
            continue
        t = time.time(); T.atlas(objs)
        hide = ('Glass', 'Leg', 'Wheel', 'Blades', 'Spinner'); wells = [o for o in objs if '.Well' in o.name]
        cache = os.path.join(bpy.app.tempdir, key)
        # each object's padding is written over its neighbours' islands when several share an atlas: bake once with the
        # padding and once without, and keep what each texel's own object says
        for o in wells: o.location.z -= 40      # (out of the way: closed, they would leave their shade on the belly)
        bpy.context.view_layer.update()
        B0, B1 = (T.bake('wind', key, objs, T.RES[key], local_ao=key in ('parts', 'up'), hide=hide, margin=m) for m in (10, 0))
        for o in wells: o.location.z += 40
        own = B1['D'][..., 3:4] > 0.5; D = T.unpack({p: np.where(own, B1[p], B0[p]) for p in B0})
        for kind, a, cs in zip(('base', 'orm', 'nrm'), T.SYNTH[key]('wind', D, ctx), ('sRGB', 'Non-Color', 'Non-Color')):
            T.save_image(f'wind_{key}_{kind}', a, cs)
        print('SET', key, len(objs), 'objects, coverage', round(float(D['mask'].mean()), 3), round(time.time() - t, 1), 's')
    T.drop_old_uvs('wind'); T.materials('wind')
    g = bpy.data.materials['wind.Glass']; b = next(n for n in g.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Alpha'].default_value = 0.12


def lod_target(nm, twin):
    for k, v in (('Body', 3800), ('Glass', 160), ('Flap', 48), ('Aileron', 52), ('Elevator', 110), ('Rudder', 60), ('Spoiler', 14), ('Leg', 110), ('Well', 14), ('Wheel', 90), ('Blades', 110), ('Spinner', 80)):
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
    out = E.export_all('wind')
    for k in ('lod0', 'lod1'):
        v = E.verify(out[k]); print('EXPORT', k, v['size'], 'bytes', v['vis_tris'], 'visible', v['hidden_tris'], 'hidden', v['bbox'], [m['name'] for m in v['materials']], [(i['name'], i['bytes']) for i in v['images']])
        if k == 'lod0':
            for p, i in v['nodes'].items():
                if p.count('/') <= 2 and 'up_' not in p:
                    print('  ', p, i['world'], i['tris'], i['extras'] or '')

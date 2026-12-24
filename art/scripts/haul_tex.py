# Sky Runner aircraft: the Haul Runner's textures, through the shared atlas, bake and image code of sr_tex.py with its own
# paint: sage green from below that sweeps up over the tail, a cream roof and wing, an orange line between them, orange
# spinners and blade tips, riveted sheets; inside pale green walls, a treaded floor, red webbing, wooden crates, yellow and
# black edges on the ramp. Also its export.
import math, os, time
import numpy as np
import bpy
import sr_common as C
import sr_tex as T
import sr_export as E
import haul_build as A
from sr_build import Z
from sr_tex import MAT, base_tables, decal, fbm, finish, face_int, lin, line, mix, rivets, soot, sstep, vnoise, weather_common

GREEN, CREAM, INK, ORANGE = (0.300, 0.385, 0.300), (0.900, 0.880, 0.800), (0.07, 0.075, 0.07), (0.925, 0.420, 0.090)
T.LIVERY['haul'] = dict(main=GREEN, belly=GREEN, pin=ORANGE, letters=CREAM, under=CREAM, tips=GREEN, script=CREAM)
T.RES = dict(T.RES, int=2048)                                  # (a whole hold to paint)
MAT[Z['paint_white']] = (CREAM, 0.32, 0.0)
MAT[Z['decal']] = (CREAM, 0.32, 0.0)
MAT[Z['int_leather']] = ((0.300, 0.200, 0.120), 0.55, 0.0)
MAT[Z['int_plastic']] = ((0.660, 0.700, 0.625), 0.65, 0.0)     # the pale green of a freighter's inside
MAT[Z['int_metal']] = ((0.600, 0.640, 0.565), 0.50, 0.0)       # painted ribs
MAT[Z['int_fabric']] = ((0.330, 0.335, 0.325), 0.60, 0.0)      # the hold's treaded floor
MAT[Z['int_carpet']] = ((0.430, 0.455, 0.415), 0.85, 0.0)     # the flight deck's ribbed rubber
MAT[Z['int_red']] = ((0.74, 0.05, 0.04), 0.35, 0.0)
MAT[Z['int_belt']] = ((0.88, 0.56, 0.12), 0.75, 0.0)
MAT[Z['int_panel']] = ((0.430, 0.490, 0.435), 0.72, 0.0)       # the board and the levers' rail: a darker green-grey
MAT[Z['int_glare']] = ((0.235, 0.265, 0.240), 0.97, 0.0)       # the glareshield: matt, so that it shows in no window
MOVING = T.CONTROLS + ('Ramp',)
FONT = r"C:\Windows\Fonts\bahnschrift.ttf"


def cls_of(name):
    n = name.split('body.', 1)[-1]
    for k, v in (('hull', 1), ('cf', 1), ('cs', 1), ('cu', 1), ('cm', 1), ('ce', 1), ('cb', 1), ('pod', 5), ('nac', 6), ('nin', 6), ('nic', 6), ('hinge', 2), ('wout', 2), ('wlo', 2), ('wroot', 2), ('wtip', 2), ('fin', 3), ('stab', 3)):
        if n.startswith(k):
            return v
    return 7


def prep(ac):
    body = T._flatten_into(ac, 'Body', cls_fn=cls_of)
    T._split_paint(body, ac)
    for n in MOVING:
        o = T.node(ac, n); face_int(o, 'cls', 1 if n == 'Ramp' else 4); T._split_paint(o, ac)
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
    col, rough, metal = base_tables(D, ac, CREAM); paint = zone == Z['paint']; h = np.zeros(len(P), np.float32); aa = 0.008
    def put(sel, colour, cov): col[:] = mix(col, np.broadcast_to(lin(colour), col.shape), np.asarray(cov, np.float32) * sel)
    def band(t, a, b, s=aa): return sstep(-s, s, t - a) * sstep(-s, s, b - t)
    hull = paint & (cls == 1); pod = paint & (cls == 5); nac = paint & (cls == 6); one = np.ones(len(P), np.float32)
    # the body: green up to a line under the windows, which rises behind the wing until the whole tail is green
    e = A.cr([(-8.3, -0.52), (-7.2, -0.36), (-6.0, -0.22), (-4.0, -0.04), (2.0, -0.02), (3.6, 0.06), (5.0, 0.34), (6.4, 0.82), (7.4, 1.30), (10.3, 2.4)])(z)
    put(hull, GREEN, sstep(aa, -aa, y - e)); put(hull, ORANGE, band(y, e + 0.035, e + 0.095)); put(pod | nac, GREEN, one)
    glare = hull & (N[:, 1] > 0.2) & (z < A.CAN0 + 0.02) & (y > -0.70); put(glare, INK, sstep(aa, -aa, ax - 0.50 - 0.20 * (z + 6.7)) * 0.92)      # (a dark nose, against glare)
    wing = paint & ((cls == 2) | ((cls == 4) & (z < 3.0))); top = N[:, 1] > 0.0; q = ax + 0.25 * z
    put(wing, GREEN, sstep(-aa, aa, q - 9.95)); put(wing, ORANGE, band(q, 9.76, 9.86))
    hor = paint & np.isin(cls, (3, 4)) & (z > 6.0) & (np.abs(y - A.STAB_Y - 0.05 * np.maximum(0, ax - 0.3)) < 0.17) & ((ax > 0.22) | (np.abs(N[:, 1]) > 0.85)); ver = paint & np.isin(cls, (3, 4)) & (z > 6.0) & ~hor
    put(ver, GREEN, one); q = y - 0.45 * (z - 9.9); put(ver, CREAM, band(q, 3.55, 4.15)); put(ver, ORANGE, band(q, 3.40, 3.47)); put(ver, ORANGE, band(q, 4.23, 4.30)); put(hor, GREEN, sstep(-aa, aa, ax - 3.45)); put(hor, ORANGE, band(ax, 3.30, 3.37))
    def mark(sel, text, c, hgt, axes, colour, font=FONT, px=200, slant=0.0): col[:] = mix(col, np.broadcast_to(lin(colour), col.shape), decal(D, sel, text, c, hgt, axes, font=font, px=px, slant=slant))
    ring = hull & (z > -2.90) & (z < -2.80); put(hull, (0.72, 0.10, 0.06), band(z, -2.885, -2.835) * (y > -0.9) * (y < 0.72))      # (keep clear: the propellers' plane)
    for sd in (1, -1):
        r = (0, 0, -1) if sd > 0 else (0, 0, 1); s1 = (np.sign(x) == sd) & (np.abs(N[:, 0]) > 0.3)
        mark(ver & s1, 'SR-462', (0, 2.55, 9.55), 0.30, (r, (0, 1, 0)), CREAM, slant=0.12); mark(hull & s1, 'KEEP CLEAR', (0, -0.30, -2.48), 0.055, (r, (0, 1, 0)), CREAM, px=110); mark(hull & s1, 'SR-462', (0, 0.72, 4.75), 0.26, (r, (0, 1, 0)), GREEN, px=220, slant=0.12)
    mark(wing & top, 'SR-462', (9.0, 0, 0.12), 0.62, ((1, 0, 0), (0, 0, -1)), GREEN, px=240); mark(wing & ~top, 'SR-462', (-9.0, 0, 0.16), 0.70, ((-1, 0, 0), (0, 0, -1)), GREEN, px=240)
    # sheets of metal that meet in fine lines, rows of rivets beside them
    G = lambda sel, d, w=0.007, k=1.0: h.__setitem__(sel, h[sel] - k * line(d[sel], w)); wall = np.abs(N[:, 0]) > 0.55; arc = np.where(wall, y, x)
    def seam(sel, d, along, step=0.075):
        s = sel & (np.abs(d) < 0.05); G(s, d)
        for o in (-0.028, 0.028): h[s] += 0.32 * rivets(along[s], d[s] - o, step, 0.0095)
    for z0 in (-7.45, -6.95, -4.42, -3.62, -2.52, -1.32, -0.10, 1.20, 2.38, 3.55, 4.30, 5.40, 6.45, 7.10, 8.10, 9.10): seam(hull, z - z0, arc)
    for f in (lambda z: A.LOW(z) + 0.10, lambda z: A.SILL(z) - 0.44, lambda z: A.SILL(z) + 0.10): seam(hull & wall & (z > -4.4), y - f(z), z)
    seam(hull & ~wall & (y < 0) & (z < 4.3), ax - 0.62, z); seam(hull & ~wall & (y > 0) & (z > -4.4), ax - 0.60, z)
    # a crew door's outline, front left
    dx, dy = np.abs(z + 4.02) - 0.34, np.abs(y + 0.42) - 0.80; box = np.maximum(dx, dy); G(hull & (x < 0) & wall, box, 0.012); s = hull & (x < 0) & wall & (np.abs(z + 3.78) < 0.05) & (np.abs(y + 0.45) < 0.018); put(s, INK, one)
    for z0 in (-0.70, 2.1): seam(pod, z - z0, y)
    for hx, hy, hz in A.HUBS:       # the engines' cowls: joints and quick fasteners
        n = nac & (np.abs(x - hx) < 0.55); zf = hz + 0.10
        for z0 in (zf + 0.62, zf + 1.55): seam(n, z - z0, np.where(np.abs(N[:, 0]) > 0.6, y, x), 0.06)
        G(n & (np.abs(N[:, 0]) > 0.3) & (z < zf + 1.55), y - hy + 0.02, 0.009); sd = np.sign(hx)
        s = sstep(zf + 1.2, zf + 1.6, z) * sstep(zf + 3.9, zf + 1.9, z) * sstep(0.17, 0.02, np.abs(y - hy + 0.12)) * (np.sign(x - hx) == sd) * (0.35 + 0.65 * fbm(P * [1, 1, 0.25], 6, 3, 23)); put(n, (0.09, 0.08, 0.07), 0.60 * s)
        s = wing & ~top & (np.abs(x - hx - sd * 0.42) < 0.35); put(s, (0.12, 0.11, 0.10), 0.35 * sstep(0.35, 0.02, np.abs(x - hx - sd * 0.42)) * sstep(-1.0, -0.3, z) * fbm(P * [1, 1, 0.25], 5, 3, 29))
    wn = wing & (cls == 2); lead = (z - A.W.le(ax)).astype(np.float32)
    for x0 in (1.6, 2.7, 4.05, 5.2, 5.95, 7.5, 8.7, 9.7, 11.08): seam(wn, ax - x0, z)
    seam(wn & (ax > 1.4), lead - 0.34, ax, 0.09); seam(wn & (ax > 1.4), z - 0.40, ax, 0.09); boot = wing & (lead < 0.16) & (ax > 1.5); put(boot & ~nac, (0.10, 0.10, 0.10), sstep(aa, -aa, lead - 0.15))      # (black rubber on the leading edge, against ice)
    for y0 in (1.9, 2.95, 3.95): seam(ver & (z < A.FIN_H), y - y0, z)
    for x0 in (1.2, 2.3, 3.4): seam(hor & (z < A.STAB_H), ax - x0, z)
    for x0 in (4.9, 8.4): rr = np.hypot(ax - x0, z + 0.05); s = wing & top & (rr < 0.10); G(s, rr - 0.066); s = s & (rr < 0.062); col[s] = lin((0.72, 0.73, 0.74)); metal[s] = 1; rough[s] = 0.3
    weather_common(D, col, rough, metal, seed=47, dirt=0.55); ex = zone == Z['exhaust']; hot = 0.5 + 0.5 * vnoise(P, 14, 9); col[ex] = mix(np.broadcast_to(lin((0.40, 0.36, 0.33)), col[ex].shape), np.broadcast_to(lin((0.33, 0.21, 0.16)), col[ex].shape), hot[ex].astype(np.float32)); metal[ex] = 1; rough[ex] = 0.42
    s = (pod | (hull & (y < -1.2))) * sstep(-1.0, 0.8, z) * sstep(5.5, 1.5, z) * fbm(P, 3.5, 3, 31); put(pod | hull, (0.30, 0.25, 0.18), 0.45 * s)      # (mud from the wheels)
    pz = paint | (zone == Z['paint_white']); rough[pz] = np.clip(rough[pz], 0.22, 0.65); rough[glare & (ax < 0.50 + 0.20 * (z + 6.7))] = 0.8; rough[boot] = 0.75
    return finish(D, col, rough, metal, h, ao_gain=0.9, depth=0.0045)


def synth_parts(ac, D, ctx):
    P, N, zone = D['P'], D['N'], D['zone']; x, y, z = P[:, 0], P[:, 1], P[:, 2]; col, rough, metal = base_tables(D, ac, GREEN); h = np.zeros(len(P), np.float32); ty = zone == Z['tyre']
    for tag in ('L', 'R', 'N'):
        g = ctx.gear[tag]; a = np.asarray(g['axle'], np.float32); dx = np.abs(x - a[0]) - g['half']; rr = np.hypot(y - a[1], z - a[2]); s = ty & (np.abs(dx) < g['W'] * 0.7) & (rr < g['R'] * 1.08); tread = s & (rr > g['R'] * 0.9)
        gr = sum(line(dx - k * g['W'], 0.010) for k in (-0.26, -0.09, 0.09, 0.26)); h[tread] -= np.clip(gr, 0, 1)[tread]; h[s & ~tread] += 0.4 * line(rr[s & ~tread] - g['R'] * 0.74, 0.008)
    hb = zone == Z['hub']; col[hb] = mix(col[hb], np.broadcast_to(lin((0.18, 0.15, 0.12)), col[hb].shape), 0.3 * (1 - D['ao'][hb]))
    # dark blades with orange tips, orange spinners
    b = zone == Z['blade']; rr = np.min([np.hypot(x - hx, y - hy) for hx, hy, _ in A.HUBS], 0); col[b] = lin((0.085, 0.088, 0.090)); rough[b] = 0.42; metal[b] = 0
    col[:] = mix(col, np.broadcast_to(lin(ORANGE), col.shape), (b * sstep(1.170, 1.180, rr)).astype(np.float32)); s = (zone == Z['paint_white']) & (z < A.HUBS[0][2] + 0.30) & (y > 0.5); col[s] = lin(ORANGE); rough[s] = 0.25
    weather_common(D, col, rough, metal, seed=15, dirt=0.8); d = sstep(-1.45, -2.25, y) * (0.2 + 0.8 * fbm(P, 6, 3, 41)) * ~ty * 0.5; col[:] = mix(col, np.broadcast_to(lin((0.34, 0.29, 0.21)), col.shape), d); rough += 0.2 * d
    return finish(D, col, rough, metal, h, ao_gain=0.9, depth=0.0025)


def synth_int(ac, D, ctx):
    """inside: pale painted walls, a floor of treaded metal, wooden crates, red webbing, a green-grey flight deck; yellow and black on the ramp's edges"""
    P, N, zone = D['P'], D['N'], D['zone']; x, y, z = P[:, 0], P[:, 1], P[:, 2]; hold = z > A.BULK + 0.05
    col, rough, metal = base_tables(D, ac, (0.3, 0.3, 0.3)); h = np.zeros(len(P), np.float32); big = fbm(P, 5, 3, 51)
    le = (zone == Z['int_leather']) & ~hold; c = np.where(np.abs(N[:, 2]) > np.abs(N[:, 1]), y, z); ph = np.mod(c, 0.095) - 0.0475; seat = le & (np.abs(x) < 0.24)
    h[seat] -= 1.1 * line(ph[seat], 0.010); h[le] += 0.12 * fbm(P[le], 60, 2, 52); col[le] *= (0.90 + 0.22 * big[le])[:, None]; rough[le] += 0.12 * big[le]
    wd = (zone == Z['int_leather']) & hold; u = np.where(np.abs(N[:, 1]) > 0.7, x, y); g = fbm(P[wd] * [9, 9, 1.2], 6, 3, 57); col[wd] = lin((0.62, 0.47, 0.30)) * (0.72 + 0.45 * g)[:, None]; rough[wd] = 0.8; k = line(np.mod(u[wd], 0.13) - 0.065, 0.007); h[wd] -= k; col[wd] *= (1 - 0.6 * np.clip(k, 0, 1))[:, None]
    li = zone == Z['int_plastic']; n1 = vnoise(P[li], 120, 61); h[li] += 0.25 * n1; col[li] *= ((0.94 + 0.06 * n1) * (0.90 + 0.18 * big[li]))[:, None]
    low = li & hold & (y < -0.55); col[low] *= 0.62      # (a darker kick strip along the walls)
    fl = zone == Z['int_fabric']; a, b = np.mod(x + z, 0.09) - 0.045, np.mod(x - z, 0.09) - 0.045; cell = (np.floor((x + z) / 0.09) + np.floor((x - z) / 0.09)) % 2 > 0.5; dia = np.where(cell, (np.abs(a) < 0.008) & (np.abs(b) < 0.030), (np.abs(b) < 0.008) & (np.abs(a) < 0.030)); h[fl] += 1.0 * dia[fl]; col[fl] *= (0.80 + 0.30 * big[fl] + 0.18 * dia[fl])[:, None]
    be = (zone == Z['int_belt']) & hold; edge = be & ((z > A.HINGE) | (y < -1.0)); web = be & ~edge & (y < 0.2) & (np.abs(x) > 0.8); col[web] = lin((0.560, 0.105, 0.065)); q = np.mod(z[web], 0.16) < 0.018; col[web] *= np.where(q, 0.35, 1.0)[:, None]; h[web] += 0.5 * (np.mod(z[web], 0.02) < 0.010)
    st = edge & (np.mod(z + x + y, 0.24) < 0.12); col[st] = lin((0.05, 0.05, 0.05))
    # the flight deck: sheets and rivets on its walls, grained cloth on the glareshield, a chart of a coast
    fd = li & ~hold & (z < A.LEDGE + 0.1)
    for d, al in [(z - q, y) for q in (-5.95, -5.40, -5.02)] + [(y - 0.62, z), (np.abs(x) - 0.42, z)]:
        s = fd & (np.abs(d) < 0.05); h[s] -= line(d[s], 0.006)
        for o in (-0.026, 0.026): h[s] += 0.4 * rivets(al[s], d[s] - o, 0.07, 0.009)
    gl = zone == Z['int_glare']; g = vnoise(P[gl], 260, 73); h[gl] += 1.1 * g; col[gl] *= (0.82 + 0.36 * g)[:, None]
    ch = (zone == Z['paint_white']) & ~hold & (x > 0.3) & (z < -6.1); v = fbm(P[ch] * [1, 1.1, 0], 5, 3, 77); m = sstep(0.49, 0.51, v)[:, None]; c2 = lin((0.66, 0.79, 0.82)) * (1 - m) + lin((0.84, 0.80, 0.62)) * m; col[ch] = c2; rough[ch] = 0.8
    pad = le & (np.abs(x) > 0.95); q = line(np.mod(z[pad], 0.17) - 0.085, 0.006); h[pad] -= q; col[pad] = lin((0.560, 0.520, 0.410)) * (0.92 + 0.12 * big[pad] - 0.25 * np.clip(q, 0, 1))[:, None]      # (padding on the sides, sewn in strips)
    ca = zone == Z['int_carpet']; h[ca] += 0.8 * (np.mod(x[ca], 0.020) < 0.009)
    pn = np.isin(zone, (Z['int_panel'], Z['int_glare'])); h[pn] += 0.3 * vnoise(P[pn], 200, 71)
    weather_common(D, col, rough, metal, seed=7, dirt=0.7)
    return finish(D, col, rough, metal, h, ao_gain=0.55, depth=0.0015)


T.SYNTH.update(ext=synth_ext, parts=synth_parts, int=synth_int)
KEYS = {}


def run(ctx, only=None):
    p = os.path.join(T.TEX, 'panel_placeholder.png')
    if bpy.data.images.get('panel_placeholder') is None and os.path.exists(p):
        bpy.data.images.load(p).name = 'panel_placeholder'
    prep('haul')
    try:
        q = bpy.context.preferences.addons['cycles'].preferences; q.compute_device_type = 'OPTIX'; q.get_devices(); [setattr(d, 'use', True) for d in q.devices]
    except Exception as e:
        print('no GPU', e)
    for key, objs in T.sets_of('haul').items():
        if only and key not in only:
            continue
        t = time.time(); T.atlas(objs)
        hide = ('Glass', 'Leg', 'Wheel', 'Blades', 'Spinner'); wells = [o for o in objs if '.Well' in o.name]
        cache = os.path.join(bpy.app.tempdir, key)
        # each object's padding is written over its neighbours' islands when several share an atlas: bake once with the
        # padding and once without, and keep what each texel's own object says
        for o in wells: o.location.z -= 40      # (out of the way: closed, they would leave their shade on the belly)
        bpy.context.view_layer.update()
        B0, B1 = (T.bake('haul', key, objs, T.RES[key], local_ao=key in ('parts', 'up'), hide=hide, margin=m) for m in (10, 0))
        for o in wells: o.location.z += 40
        own = B1['D'][..., 3:4] > 0.5; D = T.unpack({p: np.where(own, B1[p], B0[p]) for p in B0})
        for kind, a, cs in zip(('base', 'orm', 'nrm'), T.SYNTH[key]('haul', D, ctx), ('sRGB', 'Non-Color', 'Non-Color')):
            T.save_image(f'haul_{key}_{kind}', a, cs)
        print('SET', key, len(objs), 'objects, coverage', round(float(D['mask'].mean()), 3), round(time.time() - t, 1), 's')
    T.drop_old_uvs('haul'); T.materials('haul')
    g = bpy.data.materials['haul.Glass']; b = next(n for n in g.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Alpha'].default_value = 0.12


def lod_target(nm, twin):
    for k, v in (('Body', 5200), ('Glass', 200), ('Ramp', 60), ('Flap', 48), ('Aileron', 52), ('Elevator', 110), ('Rudder', 60), ('Spoiler', 14), ('Leg', 110), ('Well', 14), ('Wheel', 150), ('Blades', 90), ('Spinner', 70)):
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
    out = E.export_all('haul')
    for k in ('lod0', 'lod1'):
        v = E.verify(out[k]); print('EXPORT', k, v['size'], 'bytes', v['vis_tris'], 'visible', v['hidden_tris'], 'hidden', v['bbox'], [m['name'] for m in v['materials']], [(i['name'], i['bytes']) for i in v['images']])
        if k == 'lod0':
            for p, i in v['nodes'].items():
                if p.count('/') <= 2 and 'up_' not in p:
                    print('  ', p, i['world'], i['tris'], i['extras'] or '')

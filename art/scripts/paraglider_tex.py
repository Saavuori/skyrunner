# Sky Runner paraglider trike: textures (painted with numpy, deterministic) and the glTF-ready materials.
# Every material is PBR: base colour, ORM (R occlusion, G roughness, B metallic) and a normal map, at most 2048 px.
import bpy, os, math
import numpy as np
import paraglider_common as C
import paraglider_wing as W


def _img(name, arr, path, colorspace='sRGB'):
    """arr: (h, w, 3|4) float 0..1, row 0 at the bottom (Blender's order)"""
    h, w = arr.shape[:2]
    if arr.shape[2] == 3:
        arr = np.concatenate([arr, np.ones((h, w, 1), np.float32)], axis=2)
    im = bpy.data.images.get(name)
    if im is not None:
        bpy.data.images.remove(im)
    im = bpy.data.images.new(name, w, h, alpha=True)
    im.colorspace_settings.name = colorspace
    im.pixels.foreach_set(np.clip(arr, 0, 1).astype(np.float32).ravel())
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.filepath_raw = path
    im.file_format = 'PNG'
    im.save()
    im.filepath = path
    im.source = 'FILE'
    im.reload()
    im.colorspace_settings.name = colorspace
    return im


def srgb(hexc):
    return np.array([int(hexc[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def _hash_noise(shape, seed, scale):
    """smooth value noise from a fixed integer hash (repeatable everywhere)"""
    h, w = shape
    gy, gx = int(h / scale) + 2, int(w / scale) + 2
    rng = np.random.default_rng(seed)
    g = rng.random((gy, gx)).astype(np.float32)
    ys = np.linspace(0, gy - 1.001, h); xs = np.linspace(0, gx - 1.001, w)
    y0 = ys.astype(int); x0 = xs.astype(int); fy = (ys - y0)[:, None]; fx = (xs - x0)[None, :]
    fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
    a = g[y0][:, x0]; b = g[y0][:, x0 + 1]; c = g[y0 + 1][:, x0]; d = g[y0 + 1][:, x0 + 1]
    return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy


def normal_from_height(hm, strength):
    gy, gx = np.gradient(hm)
    n = np.stack([-gx * strength, -gy * strength, np.ones_like(hm)], axis=2)
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * 0.5 + 0.5


# ---------------------------------------------------------------- the chassis palette (the first, unbaked pass)
def palette():
    N = 256; cell = N // C.PAL_CELLS
    base = np.zeros((N, N, 3), np.float32); orm = np.zeros((N, N, 3), np.float32)
    orm[..., 0] = 1; orm[..., 1] = 0.5
    for i, (name, (col, rough, metal)) in enumerate(C.SRC.items()):
        cx, cy = i % C.PAL_CELLS, i // C.PAL_CELLS
        r0 = N - (cy + 1) * cell   # rows count from the bottom
        base[r0:r0 + cell, cx * cell:(cx + 1) * cell] = srgb(col)
        orm[r0:r0 + cell, cx * cell:(cx + 1) * cell] = (1.0, rough, metal)
    nrm = np.zeros((N, N, 3), np.float32); nrm[...] = (0.5, 0.5, 1.0)
    return (_img('PG_Chassis_base', base, os.path.join(C.TEX, 'chassis_palette_base.png')),
            _img('PG_Chassis_orm', orm, os.path.join(C.TEX, 'chassis_palette_orm.png'), 'Non-Color'),
            _img('PG_Chassis_nrm', nrm, os.path.join(C.TEX, 'chassis_palette_nrm.png'), 'Non-Color'))


# ---------------------------------------------------------------- the wing atlas
WING_COLS = {
    'red': '#b8301d', 'ivory': '#ebe5d4', 'charcoal': '#2a2c30', 'amber': '#d98a14',
    'under': '#ddd6c4', 'rib': '#d8d1bf',
    'line_A': '#d9a41a', 'line_B': '#b8301d', 'line_C': '#d06418', 'line_brake': '#2f5fa8', 'riser': '#1c1d20',
    'maillon': '#a7abb0', 'carabiner': '#b9bcc0', 'toggle': '#1d1e21', 'toggle_trim': '#d06418', 'pulley': '#2a2c30',
    'line_main': '#3a3c40', 'stabilo': '#2a2c30',
}
METAL = {'maillon', 'carabiner', 'pulley'}


def wing_atlas(res=2048):
    H = Wd = res
    U = (np.arange(Wd) + 0.5) / Wd
    Vv = (np.arange(H) + 0.5) / H
    UU, VV = np.meshgrid(U, Vv)
    base = np.zeros((H, Wd, 3), np.float32)
    rough = np.full((H, Wd), 0.62, np.float32)
    metal = np.zeros((H, Wd), np.float32)
    ao = np.ones((H, Wd), np.float32)
    hgt = np.zeros((H, Wd), np.float32)
    b = W.FLAT_SPAN
    s = (UU - 0.01) / 0.98 * b - b / 2
    cw = b / W.NCELL
    cs = (s + b / 2) / cw
    cell = np.floor(cs).clip(0, W.NCELL - 1)
    t = cs - np.floor(cs)
    k = np.abs(cell + 0.5 - W.NCELL / 2)        # cells from the centre: 0.5, 1.5, ...
    px_cell = cw / b * 0.98 * Wd                # pixels per cell across
    seam_t = np.minimum(t, 1 - t) * px_cell     # pixels from the nearest rib seam
    grain = _hash_noise((H, Wd), 7, 6) - 0.5
    blotch = _hash_noise((H, Wd), 11, 180) - 0.5
    for region in ('top', 'bot'):
        v0 = 0.005 if region == 'top' else 0.505
        m = (VV >= v0 - 0.004) & (VV <= v0 + 0.454)
        x = ((VV - v0) / 0.45).clip(0, 1)
        px_x = 0.45 * H                         # pixels per chord
        col = np.zeros((H, Wd, 3), np.float32)
        if region == 'top':
            col[:] = srgb(WING_COLS['red'])
            # an ivory chevron sweeping back from the centre, its edges along the chord lines
            c0 = 0.30 + 0.035 * k; c1 = 0.47 + 0.035 * k
            chev = (x > c0) & (x < c1) & (k < 18)
            col[chev] = srgb(WING_COLS['ivory'])
            thin = (x > c1 + 0.03) & (x < c1 + 0.055) & (k < 16)
            col[thin] = srgb(WING_COLS['amber'])
            col[k > 19] = srgb(WING_COLS['charcoal'])
            col[(x < 0.07)] = srgb(WING_COLS['charcoal'])
            rough[m] = 0.50
        else:
            col[:] = srgb(WING_COLS['under'])
            col[k > 17] = srgb(WING_COLS['red'])
            col[(k > 21)] = srgb(WING_COLS['charcoal'])
            col[(x < 0.07)] = srgb(WING_COLS['charcoal'])
            rough[m] = 0.66
        # panel seams along the span and rib seams across it, both double-stitched
        hs = np.zeros((H, Wd), np.float32)
        rib = np.exp(-(seam_t / 1.6) ** 2)
        hs -= 0.9 * rib
        stitch_r = ((np.abs(seam_t - 4.0) < 0.8) & ((VV * H).astype(int) % 7 < 4)).astype(np.float32)
        hs -= 0.35 * stitch_r
        for xs in ((0.07, 0.19, 0.45, 0.74) if region == 'top' else (0.07, 0.26, 0.58)):
            d = np.abs(x - xs) * px_x
            hs += 0.6 * np.exp(-(d / 1.8) ** 2)
            hs -= 0.35 * (((np.abs(d - 4.0) < 0.8) & ((UU * Wd).astype(int) % 7 < 4)).astype(np.float32))
        # the nylon rods' ridge in the nose
        if region == 'top':
            hs += 0.25 * np.exp(-((x - 0.035) * px_x / 3.0) ** 2)
        # the line tabs under the loaded ribs, with tension wrinkles fanning from them
        if region == 'bot':
            loaded = ((cell.astype(int) - W.NCELL // 2) % 2 == 0)
            for rx in list(W.ROWS.values()) + [W.BRAKE_X - 0.02]:
                dx = (x - rx) * px_x
                near = (seam_t < 14) & (np.abs(dx) < 16)
                tab = near & loaded
                col[tab & m] = col[tab & m] * 0.82 + srgb('#f2eee4') * 0.18
                hs += 0.5 * tab * np.exp(-(seam_t / 9) ** 2) * np.exp(-(dx / 11) ** 2)
                wr = np.exp(-(seam_t / 40) ** 2) * np.exp(-(dx / 60) ** 2) * loaded
                hs += 0.25 * wr * np.sin(np.arctan2(dx, seam_t + 1e-3) * 9)
        # cloth: shading in the cell's middle (the billow takes the light), slight dye variation
        shade = 1 - 0.05 * np.sin(np.pi * t)
        col *= (shade * (1 + 0.035 * blotch) * (1 + 0.02 * grain))[..., None]
        col *= (1 - 0.28 * rib)[..., None]
        base[m] = col[m]
        hgt[m] = (hs + 0.08 * grain)[m]
        ao[m] = (1 - 0.18 * rib - 0.05 * np.sin(np.pi * t) * 0)[m]
    # ribs: pale cloth with the crossport holes (dark), seen through the openings
    rm = (VV >= 0.963) & (UU < 0.315)
    base[rm] = srgb(WING_COLS['rib']) * 0.92
    rx_ = (UU - 0.01) / 0.30; ry_ = (VV - 0.966) / 0.028
    for cx in (0.25, 0.42, 0.59):
        hole = ((rx_ - cx) * 0.30 * Wd / (0.028 * H)) ** 2 * 0.25 + (ry_ - 0.45) ** 2 < 0.06
        base[rm & hole] = srgb('#151515')
    # the swatches
    for i, name in enumerate(W.SWATCH):
        u0 = 0.335 + i * 0.054
        sm = (VV >= 0.963) & (UU >= u0) & (UU < u0 + 0.054)
        c = srgb(WING_COLS.get(name, '#808080'))
        base[sm] = c * (1 + 0.04 * grain[sm])[:, None]
        if name in METAL:
            metal[sm] = 1.0; rough[sm] = 0.3
        elif name == 'riser':
            rough[sm] = 0.8
            hgt[sm] = 0.4 * np.sin(VV[sm] * H * 2.0)
        else:
            rough[sm] = 0.55
    nrm = normal_from_height(hgt, 1.2)
    orm = np.stack([ao, rough, metal], axis=2)
    return (_img('PG_Wing_base', base, os.path.join(C.TEX, 'wing_base.png')),
            _img('PG_Wing_orm', orm, os.path.join(C.TEX, 'wing_orm.png'), 'Non-Color'),
            _img('PG_Wing_nrm', nrm, os.path.join(C.TEX, 'wing_nrm.png'), 'Non-Color'))


def prop_disc_tex(res=512):
    yy, xx = np.mgrid[0:res, 0:res]
    x = (xx + 0.5) / res * 2 - 1; y = (yy + 0.5) / res * 2 - 1
    r = np.sqrt(x * x + y * y) * (C.PROP_R + 0.01 if hasattr(C, 'PROP_R') else 0.71)
    r = np.sqrt(x * x + y * y) * 0.71
    a = np.zeros_like(r)
    blade = (r > 0.085) & (r < 0.70)
    # the blades' share of the circle: the chord over the circumference, times three
    ch = (0.045 + 0.055 * np.sin(np.pi * np.clip(0.2 + (r - 0.085) / 0.615 * 0.9, 0, 1)) ** 0.8) * (1 - 0.3 * (r - 0.085) / 0.615)
    share = 3 * ch / (2 * np.pi * np.maximum(r, 0.05))
    a[blade] = np.clip(share[blade] * 1.1, 0.05, 0.55)
    a *= 1 - np.exp(-((0.70 - r) / 0.012) ** 2) * 0.6
    ang = np.arctan2(y, x)
    a *= 1 + 0.06 * np.sin(ang * 3)
    a[r >= 0.70] = 0
    base = np.zeros((res, res, 4), np.float32)
    base[..., :3] = srgb('#1a1b1d')
    base[..., 3] = a
    orm = np.zeros((res, res, 3), np.float32); orm[...] = (1, 0.35, 0)
    nrm = np.zeros((res, res, 3), np.float32); nrm[...] = (0.5, 0.5, 1)
    return (_img('PG_PropDisc_base', base, os.path.join(C.TEX, 'propdisc_base.png')),
            _img('PG_PropDisc_orm', orm[:64, :64], os.path.join(C.TEX, 'propdisc_orm.png'), 'Non-Color'),
            _img('PG_PropDisc_nrm', nrm[:64, :64], os.path.join(C.TEX, 'propdisc_nrm.png'), 'Non-Color'))


def glass_tex():
    n = 64
    base = np.zeros((n, n, 4), np.float32); base[..., :3] = srgb('#d6e0e4'); base[..., 3] = 0.22
    orm = np.zeros((n, n, 3), np.float32); orm[...] = (1, 0.06, 0)
    nrm = np.zeros((n, n, 3), np.float32); nrm[...] = (0.5, 0.5, 1)
    return (_img('PG_Glass_base', base, os.path.join(C.TEX, 'glass_base.png')),
            _img('PG_Glass_orm', orm, os.path.join(C.TEX, 'glass_orm.png'), 'Non-Color'),
            _img('PG_Glass_nrm', nrm, os.path.join(C.TEX, 'glass_nrm.png'), 'Non-Color'))


# ---------------------------------------------------------------- materials
def _gltf_group():
    g = bpy.data.node_groups.get('glTF Material Output')
    if g is None:
        g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    return g


def material(name, imgs, alpha=False, double=False, normal_strength=1.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); out.location = (600, 0)
    bs = nt.nodes.new('ShaderNodeBsdfPrincipled'); bs.location = (300, 0)
    nt.links.new(bs.outputs[0], out.inputs[0])
    tb = nt.nodes.new('ShaderNodeTexImage'); tb.image = imgs[0]; tb.location = (-400, 300)
    to = nt.nodes.new('ShaderNodeTexImage'); to.image = imgs[1]; to.location = (-400, 0)
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = imgs[2]; tn.location = (-400, -300)
    for t in (tb, to, tn):
        t.interpolation = 'Linear'
    nt.links.new(tb.outputs['Color'], bs.inputs['Base Color'])
    if alpha:
        nt.links.new(tb.outputs['Alpha'], bs.inputs['Alpha'])
    sp = nt.nodes.new('ShaderNodeSeparateColor'); sp.location = (-100, 0)
    nt.links.new(to.outputs['Color'], sp.inputs[0])
    nt.links.new(sp.outputs[1], bs.inputs['Roughness'])
    nt.links.new(sp.outputs[2], bs.inputs['Metallic'])
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.location = (-100, -300); nm.inputs['Strength'].default_value = normal_strength
    nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bs.inputs['Normal'])
    go = nt.nodes.new('ShaderNodeGroup'); go.node_tree = _gltf_group(); go.location = (300, -400)
    nt.links.new(sp.outputs[0], go.inputs['Occlusion'])
    m.use_backface_culling = not double
    try:
        m.surface_render_method = 'BLENDED' if alpha else 'DITHERED'
    except Exception:
        m.blend_method = 'BLEND' if alpha else 'OPAQUE'
    return m


def lines_alpha_tex(w=64, h=80):
    """the LinesAlpha strips' texture: one row per line colour (W.LA_BANDS), across U a soft core in a clear strip"""
    yy, xx = np.mgrid[0:h, 0:w]
    u = (xx + 0.5) / w
    base = np.zeros((h, w, 4), np.float32)
    nb = len(W.LA_BANDS)
    for i, name in enumerate(W.LA_BANDS):
        rows = (yy * nb // h) == i
        base[rows, :3] = srgb(WING_COLS[name])
    # a 2 mm line in an 8 mm strip: the core opaque, a soft edge so the mips fade it rather than break it up
    core = np.exp(-((u - 0.5) / 0.16) ** 4)
    base[..., 3] = np.clip(core * 1.0, 0, 1)
    base[:, 0, 3] = 0; base[:, -1, 3] = 0
    orm = np.zeros((8, 8, 3), np.float32); orm[...] = (1, 0.6, 0)
    nrm = np.zeros((8, 8, 3), np.float32); nrm[...] = (0.5, 0.5, 1)
    return (_img('PG_LinesAlpha_base', base, os.path.join(C.TEX, 'linesalpha_base.png')),
            _img('PG_LinesAlpha_orm', orm, os.path.join(C.TEX, 'linesalpha_orm.png'), 'Non-Color'),
            _img('PG_LinesAlpha_nrm', nrm, os.path.join(C.TEX, 'linesalpha_nrm.png'), 'Non-Color'))


def all_materials():
    return {
        'chassis': material('PG_ChassisLow', palette()),
        'wing': material('PG_Wing', wing_atlas(), double=True),
        'glass': material('PG_Glass', glass_tex(), alpha=True, double=True),
        'disc': material('PG_PropDisc', prop_disc_tex(), alpha=True, double=True),
        'lines_alpha': material('PG_LinesAlpha', lines_alpha_tex(), alpha=True, double=True),
    }

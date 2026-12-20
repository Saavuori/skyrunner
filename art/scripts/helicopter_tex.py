# Sky Runner utility helicopter: the small textures (palette, glass, the rotors' blur discs) and the materials.
# Every material is PBR: base colour, ORM (R occlusion, G roughness, B metallic) and a normal map, at most 2048 px.
import bpy, os, math
import numpy as np
import helicopter_common as C
import helicopter_body as B
import helicopter_dials as D
import paraglider_tex as PT

_img = PT._img; srgb = PT.srgb; material = PT.material


def _flat(n=8, orm=(1, 0.5, 0)):
    o = np.zeros((n, n, 3), np.float32); o[...] = orm
    nr = np.zeros((n, n, 3), np.float32); nr[...] = (0.5, 0.5, 1.0)
    return o, nr


def palette():
    n = 256; cell = n // C.PAL_CELLS
    base = np.zeros((n, n, 3), np.float32); orm = np.zeros((n, n, 3), np.float32)
    orm[..., 0] = 1; orm[..., 1] = 0.5
    for i, (name, (col, rough, metal)) in enumerate(C.SRC.items()):
        cx, cy = i % C.PAL_CELLS, i // C.PAL_CELLS
        r0 = n - (cy + 1) * cell
        base[r0:r0 + cell, cx * cell:(cx + 1) * cell] = srgb(col)
        orm[r0:r0 + cell, cx * cell:(cx + 1) * cell] = (1.0, rough, metal)
    _, nrm = _flat(n)
    return (_img('HE_Low_base', base, os.path.join(C.TEX, 'palette_base.png')),
            _img('HE_Low_orm', orm, os.path.join(C.TEX, 'palette_orm.png'), 'Non-Color'),
            _img('HE_Low_nrm', nrm, os.path.join(C.TEX, 'palette_nrm.png'), 'Non-Color'))


def glass_tex():
    base = np.zeros((64, 64, 4), np.float32); base[..., :3] = srgb('#cfdde2'); base[..., 3] = 0.16
    orm, nrm = _flat(8, (1, 0.05, 0))
    return (_img('HE_Glass_base', base, os.path.join(C.TEX, 'glass_base.png')),
            _img('HE_Glass_orm', orm, os.path.join(C.TEX, 'glass_orm.png'), 'Non-Color'),
            _img('HE_Glass_nrm', nrm, os.path.join(C.TEX, 'glass_nrm.png'), 'Non-Color'))


def disc_tex(name, radius, r0, chord, blades, tip_from, res=512):
    """a spinning rotor: each radius as opaque as the blades' share of its circle, the yellow tips a ring"""
    yy, xx = np.mgrid[0:res, 0:res]
    x = (xx + 0.5) / res * 2 - 1; y = (yy + 0.5) / res * 2 - 1
    r = np.sqrt(x * x + y * y) * radius
    share = blades * chord / (2 * np.pi * np.maximum(r, 0.05))
    a = np.clip(share * 5.0, 0.07, 0.6)        # stronger than the true share: a disc that thin does not read in a headset
    a[r < r0] = np.clip(0.5 - (r0 - r[r < r0]) / r0 * 0.2, 0, 1)      # the hub's blur
    a *= np.clip((radius * 0.995 - r) / (radius * 0.012), 0, 1)       # a soft rim
    ang = np.arctan2(y, x)
    a *= 1 + 0.10 * np.sin(ang * blades * 2) + 0.05 * np.sin(ang * 7 + 1.3)
    base = np.zeros((res, res, 4), np.float32)
    base[..., :3] = srgb(C.SRC['blade'][0])
    tip = r > tip_from
    base[tip, :3] = srgb(C.SRC['blade_tip'][0])
    a[tip] = np.clip(a[tip] * 1.6, 0, 0.6)
    base[..., 3] = np.clip(a, 0, 1)
    orm, nrm = _flat(8, (1, 0.45, 0))
    return (_img(name + '_base', base, os.path.join(C.TEX, name.lower()[3:] + '_base.png')),
            _img(name + '_orm', orm, os.path.join(C.TEX, name.lower()[3:] + '_orm.png'), 'Non-Color'),
            _img(name + '_nrm', nrm, os.path.join(C.TEX, name.lower()[3:] + '_nrm.png'), 'Non-Color'))


def instruments():
    path = D.draw(os.path.join(C.TEX, 'instruments.png'))
    im = bpy.data.images.get('HE_Instruments_base')
    if im:
        bpy.data.images.remove(im)
    im = bpy.data.images.load(path); im.name = 'HE_Instruments_base'
    orm, nrm = _flat(8, (1, 0.55, 0))
    return (im, _img('HE_Instruments_orm', orm, os.path.join(C.TEX, 'instruments_orm.png'), 'Non-Color'),
            _img('HE_Instruments_nrm', nrm, os.path.join(C.TEX, 'instruments_nrm.png'), 'Non-Color'))


def lit(name, imgs):
    """the instruments' atlas glowing: the warning lights' lit caps"""
    m = material(name, imgs)
    nt = m.node_tree
    bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tb = next(n for n in nt.nodes if n.type == 'TEX_IMAGE' and n.image == imgs[0])
    nt.links.new(tb.outputs['Color'], bs.inputs['Emission Color'])
    bs.inputs['Emission Strength'].default_value = 1.0
    return m


def all_materials():
    ins = instruments()
    return {
        'low': material('HE_Low', palette()),
        'glass': material('HE_Glass', glass_tex(), alpha=True, double=True),
        'disc': material('HE_RotorDisc', disc_tex('HE_RotorDisc', B.R_MAIN + 0.02, 0.30, B.CHORD, 2, 3.72), alpha=True, double=True),
        'tdisc': material('HE_TailRotorDisc', disc_tex('HE_TailRotorDisc', B.TR_R + 0.01, 0.06, B.TR_CHORD, 2, 0.50, 256), alpha=True, double=True),
        'inst': material('HE_Instruments', ins),
        'inst_lit': lit('HE_InstrumentsLit', ins),
    }

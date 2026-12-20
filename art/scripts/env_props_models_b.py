# Sky Runner props: the airfield and human traces (see env_props_models.py). Close-up props: up to about 1,500
# triangles at LOD0 where the silhouette gains, a cheap LOD1 (20-300) for distance.
import math
import numpy as np
from env_props_lib import lin, grad, bez, arc, ring, unit
from env_props_models import asset, ALL, COOL, rope, tuft

FIELD = ['airfield_apron']
HOME = ['settlement', 'airfield_apron']


def wheel(b, c, R, wd, n=12, tint=None, yaw=0.0, lean=0.0, disc_tint=None):
    """a wheel standing on its tread: the axle along local X, c its centre"""
    with b.at(c, (0, lean, yaw)):
        nn = b.n(n, max(5, n // 2))
        rings = [ring((x, 0, 0), (1, 0, 0), r, n=nn) for x, r in ((-wd / 2, R * 0.9), (-wd / 4, R), (wd / 4, R), (wd / 2, R * 0.9))] if b.hi() else \
            [ring((x, 0, 0), (1, 0, 0), R, n=nn) for x in (-wd / 2, wd / 2)]
        b.skin(rings, 'tyre_tread', tint=tint, along=[0, 0.3, 0.7, 1] if b.hi() else [0, 1], cap0=True, cap1=True, cap_cell='wheel_disc', cap_tint=disc_tint)


def bar(b, p0, p1, r, cell='metal_paint', tint=None, n=4, **kw):
    b.tube([p0, p1], r, cell, n=n, tint=tint, **kw)


# ---------------------------------------------------------------- apron clutter
@asset('wheel_chocks', 'airfield', 'a pair of yellow wheel chocks on a rope, 0.6 m', FIELD, per100=0.5, spacing=4, lod0_to=12, cull=45, near=['parking_spot', 'aircraft_wheel'],
       note='one chock in front of and one behind a main wheel; or left lying at an empty stand')
def wheel_chocks(b):
    prof = [(-0.1, 0), (0.1, 0), (0.1, 0.025), (0.02, 0.09), (-0.04, 0.13), (-0.1, 0.13)]
    for x, yaw in ((-0.24, 8), (0.24, 172)):
        with b.at((x, 0, 0), (0, 0, yaw)):
            b.extrude(prof, -0.11, 0.11, 'metal_paint', end='hazard', tint='#e3b21c', skip=(0,))
    rope(b, [(-0.2, 0.02, 0.1), (-0.08, 0.1, 0.02), (0.06, -0.06, 0.012), (0.2, -0.02, 0.1)], 0.008, n=b.n(4, 3))


@asset('tiedown_ring', 'airfield', 'a tie-down anchor: an iron ring on a concrete pad, 0.35 m', FIELD, per100=0.6, spacing=5, shade=False, lod0_to=10, cull=30,
       near=['parking_spot'], note='three to a stand: under each wing and under the tail')
def tiedown_ring(b):
    b.ao = (0.03, 0.8)
    b.box((0, 0, 0), (0.36, 0.36, 0.03), 'rock', tint='#d9d6cc', bottom=True, skip='-z', S=0.5, taper=(0.94, 0.94))
    b.box((0, 0, 0.03), (0.12, 0.08, 0.012), 'metal_rust', bottom=True, skip='-z')
    with b.at((0, 0, 0.04), (62, 0, 20)):
        b.tube(arc((0, 0, 0.045), 0.05, 0, 360, k=b.n(10, 5), plane='xz'), 0.008, 'steel', n=b.n(5, 3), tint='#a08878')


@asset('rope_coil', 'airfield', 'a coiled tie-down rope with a hook, 0.5 m', FIELD + ['settlement', 'beach'], per100=0.4, spacing=5, shade=False, lod0_to=10, cull=30,
       near=['parking_spot', 'tiedown_ring', 'rowboat', 'jetty_post'])
def rope_coil(b):
    b.ao = (0.03, 0.75)
    k = b.n(30, 14)
    pts = []
    for i in range(k + 1):
        t = i / k
        a = t * 2 * math.pi * 3.2
        r = 0.2 - 0.03 * math.sin(t * 9) - 0.04 * t
        pts.append((r * math.cos(a), r * math.sin(a), 0.014 + 0.02 * t + 0.006 * math.sin(a * 2)))
    pts += [(0.24, 0.1, 0.014), (0.36, 0.22, 0.012), (0.5, 0.2, 0.012)]
    b.lod, keep = 0, b.lod
    rope(b, pts, 0.011, n=4 if keep == 0 else 3)
    b.lod = keep
    with b.at((0.5, 0.2, 0.012), (0, 0, -10)):
        b.tube(arc((0.035, 0, 0), 0.03, 180, -90, k=b.n(6, 3), plane='xy'), 0.005, 'steel', n=3)


@asset('tiedown_rope', 'airfield', 'a tie-down rope from a ground ring up to a wing, 2.2 m (the top end is free)', FIELD, per100=0.3, spacing=4, shade=False, lod0_to=14,
       cull=45, near=['parking_spot', 'aircraft_wing'], sway=0.15,
       note='the rope rises from the origin to (0.55, 1.9, 0) m (glTF: x, y up, z); rotate and scale it to reach the wing\'s tie-down point')
def tiedown_rope(b):
    b.ao = None
    b.tube(arc((0, 0, 0.03), 0.03, 0, 360, k=b.n(8, 4), plane='xz'), 0.006, 'steel', n=3)
    pts = [(0, 0, 0.05), (0.14, 0, 0.5), (0.3, 0, 1.0), (0.44, 0, 1.5), (0.55, 0, 1.9)]
    b.tube(pts, 0.009, 'rope', n=b.n(4, 3), S=0.22, sw=lambda P: 0.5 * np.sin(np.clip(P[:, 2] / 1.9, 0, 1) * math.pi))
    b.tube([(0.02, 0.0, 0.07), (0.04, 0.03, 0.16), (0.0, 0.05, 0.02)], 0.009, 'rope', n=3, S=0.22)
    b.pivot('top', (0.55, 0, 1.9))


@asset('traffic_cone', 'airfield', 'a scuffed orange cone with two white bands, 0.5 m', FIELD + ['settlement'], per100=0.5, spacing=2, cluster=(1, 4, 3), lod0_to=14, cull=80,
       near=['parking_spot', 'fuel', 'apron_edge'])
def traffic_cone(b):
    b.box((0, 0, 0), (0.36, 0.36, 0.03), 'cone', bottom=True, skip='-z', fit=True, taper=(0.96, 0.96), tint='#ffffff') if False else None
    n = b.n(12, 6)
    b.box((0, 0, 0), (0.36, 0.36, 0.028), 'plain_dark', bottom=True, skip='-z', tint='#5a5a5a')
    b.lathe([(0.15, 0.028), (0.135, 0.04), (0.035, 0.5), (0.03, 0.51)], 'cone', n=n, vs=[0.15, 0.17, 0.98, 1.0])
    b.lathe([(0.03, 0.51), (0, 0.51)], 'plain_dark', n=n)


@asset('oil_drum', 'airfield', 'a blue 200-litre oil drum, 0.88 m', FIELD + ['settlement'], per100=0.25, spacing=1.0, cluster=(1, 4, 1.6), lod0_to=18, cull=140,
       near=['hangar', 'fuel', 'shed'])
def oil_drum(b, tint='#2f66a8', lean=(0, 0)):
    n = b.n(16, 8)
    with b.at((0, 0, 0), (lean[0], lean[1], 0)):
        zs = [(0.285, 0.0), (0.29, 0.012)] + ([(0.29, 0.28), (0.298, 0.295), (0.29, 0.31), (0.29, 0.57), (0.298, 0.585), (0.29, 0.6)] if b.hi() else []) + [(0.29, 0.868), (0.285, 0.88)]
        b.lathe(zs, 'drum_side', n=n, tint=tint, vs=[1 - z / 0.88 for r, z in zs][::-1] if False else [z / 0.88 for r, z in zs])
        b.lathe([(0.285, 0.88), (0.27, 0.88), (0.265, 0.862), (0, 0.862)], 'metal_paint', n=n, tint=tint)
        if b.hi():
            b.cyl((0.17, 0.05, 0.862), (0.17, 0.05, 0.885), 0.03, 'steel', n=7, cap=(False, True))
            b.cyl((-0.16, -0.1, 0.862), (-0.16, -0.1, 0.875), 0.014, 'steel', n=5, cap=(False, True))


@asset('oil_drum_rusty', 'airfield', 'a rusty dented drum lying on its side, 0.88 m long', FIELD + ['settlement', 'beach'], per100=0.08, spacing=6, lod0_to=18, cull=120,
       near=['shed', 'hangar', 'wreck'])
def oil_drum_rusty(b):
    with b.at((0, 0, 0.275), (0, 84, 20)):
        with b.at((0, 0, -0.44)):
            n = b.n(14, 7)
            b.lathe([(0.285, 0.0), (0.29, 0.012), (0.27, 0.3), (0.29, 0.6), (0.29, 0.868), (0.285, 0.88)], 'metal_rust', n=n, squash=(1.0, 0.93))
            b.lathe([(0.285, 0.88), (0.265, 0.862), (0, 0.862)], 'metal_rust', n=n, squash=(1.0, 0.93), tint='#c9a890')
            b.lathe([(0, 0.02), (0.265, 0.02), (0.285, 0.0)], 'metal_rust', n=n, squash=(1.0, 0.93), tint='#8a7060')
    if b.hi():
        tuft(b, (0.1, 0.33, 0), 0.4, 0.3, k=2, tint='#c9cf90')


@asset('jerry_can', 'airfield', 'a red steel jerry can, 0.47 m', FIELD + ['settlement'], per100=0.3, spacing=1.0, cluster=(1, 3, 0.8), lod0_to=12, cull=50,
       near=['fuel', 'hangar', 'shed', 'wreck', 'tent'])
def jerry_can(b, tint='#b3261c'):
    prof = [(-0.17, 0), (0.17, 0), (0.17, 0.36), (0.09, 0.42), (-0.17, 0.42)]
    with b.at((0, 0, 0), (0, 0, 90)):
        b.extrude(prof, -0.085, 0.085, 'metal_paint', end='jerry_side', tint=tint, skip=(0,))
    with b.at((0, 0, 0), (0, 0, 0)):
        for x in ((-0.05, 0, 0.05) if b.hi() else (0,)):
            b.box((x, 0.05, 0.45), (0.022 if b.hi() else 0.12, 0.17, 0.02), 'metal_paint', tint=tint)
        for y in (-0.03, 0.13):
            b.box((0, y, 0.43), (0.13, 0.016, 0.03), 'metal_paint', tint=tint, skip='-z')
        b.cyl((0, -0.13, 0.385), (0, -0.165, 0.435), 0.028, 'steel', n=b.n(7, 4), cap=(False, True))


@asset('fuel_hose_reel', 'airfield', 'a fuel hose reel on a stand, hose wound on and the nozzle hung up, 1.1 m', FIELD, per100=0.04, spacing=20, lod0_to=20, cull=140,
       near=['fuel', 'hangar'], align='upright')
def fuel_hose_reel(b):
    red = '#a8281e'
    for s in (-1, 1):
        for y in (-0.32, 0.32):
            bar(b, (s * 0.3, y, 0.0), (s * 0.24, 0, 0.62), 0.022, tint='#4a4f54', n=b.n(5, 3))
        b.box((s * 0.3, 0, 0), (0.06, 0.8, 0.04), 'metal_paint', tint='#4a4f54', bottom=True, skip='-z')
        # the flange
        n = b.n(16, 8)
        b.skin([ring((s * 0.2, 0, 0.62), (s, 0, 0), 0.36, n=n), ring((s * 0.215, 0, 0.62), (s, 0, 0), 0.36, n=n)], 'metal_paint', tint=red, cap0=True, cap1=True)
        if b.hi():
            b.cyl((s * 0.215, 0, 0.62), (s * 0.27, 0, 0.62), 0.05, 'steel', n=7, cap=(False, True))
    n = b.n(14, 7)
    b.skin([ring((x, 0, 0.62), (1, 0, 0), r, n=n) for x, r in ((-0.2, 0.25), (-0.13, 0.29), (-0.05, 0.27), (0.04, 0.3), (0.12, 0.27), (0.2, 0.26))][::(1 if b.hi() else 5)],
           'tyre_tread', tint='#3a3a3c', along=None)
    # the free end of the hose, over a hook to the nozzle
    pts = [(0.1, -0.28, 0.5), (0.12, -0.36, 0.3), (0.16, -0.34, 0.08), (0.3, -0.2, 0.03), (0.44, -0.3, 0.03), (0.46, -0.36, 0.4), (0.4, -0.36, 0.72)]
    b.tube(pts, 0.022, 'plain_dark', n=b.n(6, 3), tint='#555558')
    bar(b, (0.3, -0.32, 0.0), (0.4, -0.34, 0.86), 0.016, tint='#4a4f54', n=b.n(4, 3))
    with b.at((0.4, -0.36, 0.76), (20, 0, 0)):
        b.cyl((0, 0, -0.04), (0, 0, 0.1), 0.028, 'steel', n=b.n(7, 4))
        b.cyl((0, 0, 0.1), (0, -0.14, 0.14), 0.016, 'steel', n=b.n(6, 3), cap=(False, True))
        b.box((0, 0.04, 0.02), (0.02, 0.07, 0.1), 'metal_paint', tint=red)
    # the crank
    if b.hi():
        b.tube([(0.27, 0, 0.62), (0.3, 0, 0.62), (0.3, 0.1, 0.72), (0.38, 0.1, 0.72)], 0.012, 'steel', n=4, cap=(False, True))


@asset('toolbox', 'airfield', 'a red steel toolbox with a spanner beside it, 0.5 m', FIELD + ['settlement'], per100=0.15, spacing=6, lod0_to=10, cull=40,
       near=['hangar', 'parking_spot', 'wreck', 'shed'])
def toolbox(b):
    red = '#a82a22'
    b.box((0, 0, 0), (0.5, 0.21, 0.16), 'metal_paint', tint=red, bottom=True, skip='-z')
    with b.at((0, 0, 0.16), (0, 0, 0)):
        b.extrude([(-0.105, 0), (0.105, 0), (0.085, 0.05), (0.03, 0.07), (-0.03, 0.07), (-0.085, 0.05)], -0.25, 0.25, 'metal_paint', tint='#b8332a', skip=(0,))
    b.tube([(-0.1, 0, 0.225), (-0.1, 0, 0.27), (0.1, 0, 0.27), (0.1, 0, 0.225)], 0.008, 'steel', n=b.n(4, 3))
    if b.hi():
        for x in (-0.16, 0.16):
            b.box((x, -0.108, 0.15), (0.035, 0.01, 0.05), 'steel')
        with b.at((0.42, -0.05, 0.004), (0, 0, 35)):
            b.box((0, 0, 0), (0.2, 0.018, 0.006), 'steel', bottom=True, skip='-z')
            for x, r in ((-0.11, 0.022), (0.11, 0.018)):
                b.cyl((x, 0, 0), (x, 0, 0.007), r, 'steel', n=6, cap=(False, True))
        with b.at((0.3, 0.2, 0.0), (0, 0, -20)):
            b.box((0, 0, 0), (0.16, 0.1, 0.012), 'canvas', bottom=True, skip='-z', tint='#8a6a4a')


def crate(b, c, size, yaw=0.0, battens=True):
    sx, sy, sz = size
    with b.at(c, (0, 0, yaw)):
        b.box((0, 0, 0), size, 'crate_side', bottom=True, fit=True)
        if battens and b.hi():
            t = 0.022; w = 0.07
            for sxn in (-1, 1):
                for syn in (-1, 1):
                    b.box((sxn * (sx / 2 + t / 2 - 0.002), syn * (sy / 2 - w / 2), 0), (t, w, sz), 'planks_fresh', bottom=True, grain=2, S=0.8)
                b.box((sxn * (sx / 2 + t / 2 - 0.002), 0, sz - w), (t, sy - 2 * w, w), 'planks_fresh', bottom=True, grain=1, S=0.8, skip='+y-y')
                b.box((sxn * (sx / 2 + t / 2 - 0.002), 0, 0), (t, sy - 2 * w, w), 'planks_fresh', bottom=True, grain=1, S=0.8, skip='+y-y')
            for syn in (-1, 1):
                for z in (0, sz - w):
                    b.box((0, syn * (sy / 2 + t / 2 - 0.002), z), (sx + 2 * t, t, w), 'planks_fresh', bottom=True, grain=0, S=0.8)


@asset('crate_wood', 'airfield', 'a wooden cargo crate, 0.8 m', FIELD + ['settlement', 'beach'], per100=0.3, spacing=1.2, cluster=(1, 4, 2.0), lod0_to=16, cull=120,
       near=['hangar', 'parking_spot', 'cargo', 'jetty'])
def crate_wood(b):
    crate(b, (0, 0, 0), (0.8, 0.6, 0.6))


@asset('crates_stack', 'airfield', 'three crates stacked, the top one askew, 1.15 m', FIELD + ['settlement'], per100=0.08, spacing=8, lod0_to=18, cull=150,
       near=['hangar', 'cargo'])
def crates_stack(b):
    crate(b, (-0.42, 0, 0), (0.8, 0.6, 0.6), 3)
    crate(b, (0.44, 0.05, 0), (0.7, 0.7, 0.5), -6)
    crate(b, (-0.2, 0.02, 0.6), (0.6, 0.5, 0.5), 24)


@asset('pallet', 'airfield', 'a wooden pallet, 1.2 x 0.8 m', FIELD + ['settlement'], per100=0.25, spacing=1.5, cluster=(1, 3, 2.5), lod0_to=14, cull=90,
       near=['hangar', 'cargo', 'shed'], note='stack two or three, or lean one on a wall')
def pallet(b):
    if b.hi():
        for i in range(5):
            b.box((0, -0.3275 + i * 0.16375, 0.122), (1.2, 0.145 if i in (0, 4) else 0.1, 0.022), 'planks_fresh', bottom=True, grain=0, S=1.2,
                  tint=(0.85 + 0.15 * b.rng.random(),) * 3)
        for x in (-0.55, 0, 0.55):
            b.box((x, 0, 0.1), (0.1, 0.8, 0.022), 'planks_fresh', bottom=True, grain=1, S=1.2, tint='#d9d0c0')
            for y in (-0.35, 0, 0.35):
                b.box((x, y, 0.022), (0.1, 0.1, 0.078), 'planks_fresh', bottom=True, grain=0, end='endgrain', skip='-z+z', S=0.5)
        for y in (-0.35, 0, 0.35):
            b.box((0, y, 0), (1.2, 0.1, 0.022), 'planks_fresh', bottom=True, grain=0, S=1.2, skip='-z', tint='#c9c0b0')
    else:
        b.box((0, 0, 0.1), (1.2, 0.8, 0.044), 'planks_fresh', bottom=True, grain=0, S=1.2)
        for x in (-0.55, 0, 0.55):
            b.box((x, 0, 0), (0.1, 0.8, 0.1), 'planks_fresh', bottom=True, grain=1, S=1.2, skip='-z+z', tint='#b9b0a0')


def sack(b, c, yaw, tilt=0.0, L=0.72, wd=0.24, th=0.11, tint=None):
    with b.at(c, (tilt, 0, yaw)):
        xs = [-0.5, -0.42, -0.2, 0.05, 0.3, 0.43, 0.5] if b.hi() else [-0.5, -0.3, 0.2, 0.5]
        prof = lambda t: (1 - abs(t * 2) ** 3.0) ** 0.5 if abs(t) < 0.5 else 0.0
        sp = [(x * L, 0, th * (0.2 + 0.8 * prof(x))) for x in xs]
        wid = [wd * (0.78 + 0.22 * prof(x)) for x in xs]
        hgt = [max(0.012, th * prof(x)) for x in xs]
        b.loft(sp, wid, hgt, 'burlap', n=b.n(8, 4), tint=tint, up=(0, 0, 1))


@asset('cargo_sacks', 'airfield', 'a heap of four burlap sacks, 1.1 m', FIELD + ['settlement', 'beach'], per100=0.12, spacing=6, lod0_to=14, cull=90,
       near=['hangar', 'cargo', 'pallet', 'jetty', 'shed'])
def cargo_sacks(b):
    sack(b, (-0.14, -0.2, 0.0), 8)
    sack(b, (0.1, 0.24, 0.0), -5, tint='#e9dcc0')
    sack(b, (0.0, 0.03, 0.17), 80, tint='#d9ccb0')
    sack(b, (0.55, -0.15, 0.1), 100, tilt=38, tint='#f2e6c8')


@asset('ladder', 'airfield', 'a wooden ladder, 3 m, leaning (the top rests 2.9 m up, 0.78 m from the foot)', FIELD + ['settlement'], per100=0.04, spacing=15, lod0_to=18,
       cull=120, near=['hangar_wall', 'shed_wall'], align='upright', note='the foot at the origin, leaning toward +Z in glTF (Blender +Y... toward the wall behind it)')
def ladder(b):
    with b.at((0, 0, 0), (-15, 0, 0)):
        for s in (-1, 1):
            b.box((s * 0.21, 0, 0), (0.045, 0.024, 3.0), 'planks_fresh', bottom=True, grain=2, S=1.5, tint='#c9b99a')
        for i in range(10):
            z = 0.28 + i * 0.28
            if b.hi():
                b.cyl((-0.2, 0, z), (0.2, 0, z), 0.015, 'planks_fresh', n=6, cap=(False, False), tint='#b9a98a', S=0.5)
            else:
                b.box((0, 0, z), (0.4, 0.02, 0.03), 'planks_fresh', skip='+x-x+y', tint='#b9a98a')


@asset('wheelbarrow', 'airfield', 'a green steel wheelbarrow, 1.5 m', HOME, per100=0.05, spacing=12, lod0_to=14, cull=100, near=['shed', 'hangar', 'field_edge'])
def wheelbarrow(b):
    green = '#3f7a52'
    # the tray: outside and inside
    o = lambda w, l, z, y0: [(-w / 2, y0 - l / 2, z), (w / 2, y0 - l / 2, z), (w / 2, y0 + l / 2, z), (-w / 2, y0 + l / 2, z)]
    b.skin([o(0.36, 0.5, 0.3, 0.02), o(0.6, 0.86, 0.56, 0.0)], 'drum_side', tint=green, around='u', along=[0.05, 1])
    b.skin([o(0.6, 0.86, 0.56, 0.0), o(0.34, 0.48, 0.315, 0.02)], 'metal_rust', tint='#a89080', around='u', along=[1, 0])
    b.poly(o(0.34, 0.48, 0.315, 0.02), 'metal_rust', tint='#8a7868')
    b.poly(o(0.36, 0.5, 0.3, 0.02)[::-1], 'metal_paint', tint=green)
    if b.hi():
        b.tube([np.array(p) + np.array([0, 0, 0.004]) for p in o(0.61, 0.87, 0.56, 0.0)] + [np.array(o(0.61, 0.87, 0.56, 0.0)[0]) + np.array([0, 0, 0.004])], 0.012, 'metal_paint',
               tint=green, n=4)
    for s in (-1, 1):
        b.tube([(s * 0.3, 0.9, 0.56), (s * 0.24, 0.3, 0.32), (s * 0.16, -0.25, 0.28), (s * 0.05, -0.6, 0.2)], 0.016, 'metal_paint', tint='#3a3d40', n=b.n(5, 3))
        b.cyl((s * 0.3, 0.9, 0.56), (s * 0.31, 1.03, 0.565), 0.021, 'plain_dark', n=b.n(6, 3), cap=(False, True), tint='#6a6a6a')
        b.tube([(s * 0.23, 0.22, 0.31), (s * 0.27, 0.32, 0.0), (s * 0.27, 0.4, 0.0)], 0.014, 'metal_paint', tint='#3a3d40', n=b.n(4, 3))
        b.tube([(s * 0.27, 0.32, 0.0), (s * 0.24, 0.42, 0.33)], 0.012, 'metal_paint', tint='#3a3d40', n=3) if b.hi() else None
    wheel(b, (0, -0.6, 0.2), 0.2, 0.08, n=14, disc_tint=lin('#d9c9a0'))
    b.cyl((-0.06, -0.6, 0.2), (0.06, -0.6, 0.2), 0.012, 'steel', n=4, cap=(False, False))


@asset('bench', 'airfield', 'a slatted wooden bench, 1.6 m', HOME + ['meadow'], per100=0.05, spacing=10, lod0_to=18, cull=130, near=['terminal', 'viewpoint', 'shed', 'campfire'],
       align='upright')
def bench(b):
    wood = '#9aa58a'
    if b.hi():
        for i in range(4):
            b.box((0, -0.2 + i * 0.115, 0.44), (1.6, 0.09, 0.03), 'paint_white', tint=wood, grain=0, S=1.6, bottom=True)
        for i in range(3):
            with b.at((0, 0.21 + i * 0.025, 0.56 + i * 0.12), (-12, 0, 0)):
                b.box((0, 0, 0), (1.6, 0.025, 0.09), 'paint_white', tint=wood, grain=0, S=1.6)
    else:
        b.box((0, -0.03, 0.44), (1.6, 0.43, 0.03), 'paint_white', tint=wood, grain=0, S=1.6, bottom=True)
        with b.at((0, 0.235, 0.68), (-12, 0, 0)):
            b.box((0, 0, 0), (1.6, 0.025, 0.33), 'paint_white', tint=wood, grain=0, S=1.6)
    for s in (-1, 1):
        x = s * 0.66
        iron = '#2f3235'
        b.box((x, -0.2, 0), (0.05, 0.05, 0.44), 'metal_paint', tint=iron, bottom=True, skip='-z+z')
        b.box((x, 0.2, 0), (0.05, 0.05, 0.44), 'metal_paint', tint=iron, bottom=True, skip='-z+z')
        with b.at((x, 0.215, 0.44), (-12, 0, 0)):
            b.box((0, 0.02, 0), (0.05, 0.04, 0.46), 'metal_paint', tint=iron, bottom=True, skip='-z')
        if b.hi():
            b.box((x, 0, 0.4), (0.05, 0.42, 0.04), 'metal_paint', tint=iron, bottom=True, skip='+z')
            b.tube([(x, -0.22, 0.47), (x, -0.24, 0.66), (x, 0.0, 0.68), (x, 0.24, 0.66)], 0.018, 'metal_paint', tint=iron, n=4)


@asset('picnic_table', 'airfield', 'a weathered picnic table with fixed benches, 1.8 m', HOME + ['meadow', 'beach'], per100=0.03, spacing=14, lod0_to=20, cull=160,
       near=['terminal', 'viewpoint', 'campfire', 'shore'], align='upright')
def picnic_table(b):
    g = 'planks_grey'
    if b.hi():
        for i in range(5):
            b.box((0, -0.3 + i * 0.15, 0.73), (1.8, 0.14, 0.036), g, grain=0, S=1.8, bottom=True, tint=(0.88 + 0.12 * b.rng.random(),) * 3)
        for s in (-1, 1):
            for j in (0, 1):
                b.box((0, s * (0.66 + j * 0.15), 0.43), (1.8, 0.14, 0.036), g, grain=0, S=1.8, bottom=True, tint=(0.88 + 0.12 * b.rng.random(),) * 3)
    else:
        b.box((0, 0, 0.73), (1.8, 0.74, 0.036), g, grain=0, S=1.8, bottom=True)
        for s in (-1, 1):
            b.box((0, s * 0.735, 0.43), (1.8, 0.29, 0.036), g, grain=0, S=1.8, bottom=True)
    for x in (-0.62, 0.62):
        for s in (-1, 1):
            with b.at((x, s * 0.02, 0), (s * -31, 0, 0)):
                b.box((0, s * 0.02, 0), (0.045, 0.09, 0.87), g, grain=2, S=1.0, bottom=True, skip='-z+z', tint='#c9c2b4')
        b.box((x + 0.045, 0, 0.385), (0.045, 1.62, 0.09), g, grain=1, S=1.6, bottom=True, tint='#c9c2b4')
        b.box((x + 0.045, 0, 0.64), (0.045, 0.72, 0.09), g, grain=1, S=1.6, bottom=True, tint='#c9c2b4')
        if b.hi():
            with b.at((x * 0.5, 0, 0.56), (0, 43 * (1 if x > 0 else -1), 0)):
                b.box((0, 0, 0), (0.5, 0.07, 0.04), g, grain=0, S=1.0, tint='#b9b2a4')


@asset('signpost', 'airfield', 'a wooden fingerpost with three blank arms, 2.5 m', HOME + ['meadow', 'beach', 'forest_floor'], per100=0.02, spacing=40, lod0_to=20, cull=180,
       near=['path_junction', 'apron_edge', 'terminal'], align='upright', note='the arms are blank: letter them in the game if wanted')
def signpost(b):
    b.box((0, 0, -0.05), (0.1, 0.1, 2.5), 'planks_grey', bottom=True, grain=2, S=1.3, skip='-z+z')
    b.box((0, 0, 2.45), (0.14, 0.14, 0.08), 'planks_grey', bottom=True, taper=(0.3, 0.3), S=0.4)
    arm = [(0, 0), (0.62, 0), (0.76, 0.09), (0.62, 0.18), (0, 0.18)]
    for z, yaw, k in ((2.12, 10, 0.3), (1.88, 150, 0.5), (1.64, -95, 0.7)):
        with b.at((0, 0, z), (0, 0, yaw)):
            with b.at((0.05, 0, 0), (0, 0, 90)):
                with b.at((0, 0, 0), (0, 0, -90)):
                    pass
            # the arm's profile lies in the local XZ plane: extrude works along X, so turn the frame
            with b.at((0.04, 0, 0), (90, 0, 0)):
                with b.at((0, 0, 0), (0, 90, 0)):
                    pass
            with b.at((0.04, 0.014, 0), (0, 0, -90)):
                b.extrude([(-y, zz) for y, zz in arm][::-1], 0.0, 0.028, 'paint_white', end='paint_white', tint='#f2f0e8', S=2.0)


@asset('strip_name_board', 'airfield', 'the strip\'s name board: a blank white board on two posts under a small roof, 2.6 m wide', FIELD + ['settlement'], per100=0.01,
       spacing=200, lod0_to=30, cull=300, near=['apron_edge', 'terminal', 'strip_entrance'], align='upright',
       note='blank: put the strip\'s name on the text area given in the sidecar (text_area_gltf)')
def strip_name_board(b):
    for s in (-1, 1):
        b.box((s * 1.15, 0, -0.05), (0.11, 0.11, 2.35), 'planks_grey', bottom=True, grain=2, S=1.3, skip='-z+z')
    b.box((0, -0.065, 1.2), (2.4, 0.035, 0.8), 'signboard', bottom=True, fit=True)
    if b.hi():
        for z in (1.2, 1.94):
            b.box((0, 0.0, z), (2.3, 0.05, 0.06), 'planks_grey', bottom=True, grain=0, S=1.3)
        b.box((0.0, -0.062, 0.78), (1.0, 0.025, 0.26), 'signboard', bottom=True, fit=True, tint='#e9e2c8')
        for x in (-0.4, 0.4):
            b.box((x, -0.062, 1.04), (0.012, 0.012, 0.16), 'steel', bottom=True, skip='-z+z')
    for s in (-1, 1):
        with b.at((0, s * 0.02, 2.3), (s * 28, 0, 0)):
            b.box((0, s * -0.16, 0), (2.7, 0.36, 0.025), 'planks_grey', grain=0, S=1.4, tint='#8a8478')


strip_name_board.extra = dict(text_area_gltf=dict(centre=[0.0, 1.6, 0.0835], width_m=2.1, height_m=0.6, normal=[0, 0, 1],
                                                  note='the board\'s front face (glTF +Z; Unity mirrors X); a second small plaque below: centre [0, 0.91, 0.0755], 0.86 x 0.18 m'))


def post(b, x, y, h, r=0.06, lean=(0, 0), tint=None):
    with b.at((x, y, -0.05), (lean[0], lean[1], b.rng.uniform(0, 360))):
        n = b.n(7, 4)
        b.skin([ring((0, 0, 0), (0, 0, 1), r * 1.08, n=n), ring((0, 0, h * 0.5), (0, 0, 1), r, n=n), ring((0.012, 0, h + 0.05), (0.25, 0, 1), r * 0.92, n=n)], 'planks_grey',
               S=0.9, cap1=True, cap_cell='endgrain', tint=tint, cap_tint=lin('#a8a296'))


@asset('fence_section', 'airfield', 'a post-and-rail fence section, 3 m (a post at each 1.5 m; repeat along X)', HOME + ['meadow'], per100=0.0, spacing=3.0, lod0_to=22,
       cull=200, near=['field_edge', 'apron_edge', 'settlement_edge'], align='upright', note='sections join end to end along X: each brings the posts at 0 and 1.5 m')
def fence_section(b):
    post(b, 0, 0, 1.2, lean=(2, -2)); post(b, 1.5, 0, 1.15, lean=(-2, 1))
    for i, z in enumerate((0.38, 0.72, 1.04)):
        dz = b.rng.uniform(-0.02, 0.02)
        with b.at((1.5, -0.075, z + dz), (0, b.rng.uniform(-1.0, 1.0), 0)):
            b.box((0, 0, 0), (3.06, 0.03, 0.1), 'planks_grey', grain=0, S=1.6, tint=(0.82 + 0.18 * b.rng.random(),) * 3, skip='' if b.hi() else '-x+x')


@asset('fence_wire', 'airfield', 'a wire stock fence section, 3 m (posts at 0 and 1.5 m; repeat along X)', HOME + ['meadow'], per100=0.0, spacing=3.0, lod0_to=20, cull=140,
       near=['field_edge', 'apron_edge'], align='upright', note='the wire is an alpha-cut card: it thins out with distance; drop the section past the cull distance')
def fence_wire(b):
    post(b, 0, 0, 1.15, r=0.045, lean=(1, 2)); post(b, 1.5, 0, 1.1, r=0.04, lean=(-2, -1))
    for i in range(2):
        u = (0, 1) if i == 0 else (1, 0)
        b._add([(i * 1.5, -0.04, 0.05), (i * 1.5 + 1.5, -0.04, 0.05), (i * 1.5 + 1.5, -0.04, 1.05), (i * 1.5, -0.04, 1.05)],
               [([0, 1, 2, 3], [(u[0], 0), (u[1], 0), (u[1], 1), (u[0], 1)])], 'wire_fence')


@asset('gate', 'airfield', 'a five-bar wooden field gate between two posts, 3.2 m (the leaf is its own node, hinged)', HOME + ['meadow'], per100=0.0, spacing=30, lod0_to=24,
       cull=200, near=['fence_section', 'fence_wire', 'track'], align='upright',
       anim='the child node leaf turns about its origin\'s vertical axis (the hinge): 0 closed, up to -100 degrees open', note='fits a 3 m gap in the fence')
def gate(b):
    post(b, 0, 0, 1.45, r=0.09); post(b, 3.2, 0, 1.4, r=0.085, lean=(1, -1))
    with b.node('leaf', (0.11, 0, 0)):
        w = 'planks_grey'
        for i, z in enumerate((0.2, 0.42, 0.66, 0.92, 1.2)):
            b.box((1.6, 0, z), (2.96, 0.03, 0.085), w, grain=0, S=1.6, tint=(0.84 + 0.16 * b.rng.random(),) * 3)
        for x in (0.16, 3.04):
            b.box((x, 0.03, 0.14), (0.085, 0.035, 1.14), w, grain=2, S=1.2, bottom=True)
        if b.hi():
            b.box((1.6, 0.03, 0.14), (0.085, 0.035, 1.1), w, grain=2, S=1.2, bottom=True)
            L = math.hypot(2.88, 1.0)
            with b.at((1.6, -0.03, 0.7), (0, -math.degrees(math.atan2(1.0, 2.88)), 0)):
                b.box((0, 0, 0), (L, 0.03, 0.08), w, grain=0, S=1.6, tint='#b9b2a4')
            for z in (0.42, 1.2):
                b.box((0.13, 0.0, z), (0.2, 0.045, 0.03), 'metal_rust')
            b.tube([(3.0, -0.03, 0.92), (3.12, -0.03, 0.92), (3.12, -0.03, 0.8)], 0.008, 'metal_rust', n=3)


# ---------------------------------------------------------------- camp and settlement
@asset('campfire_ring', 'camp', 'a fire ring of stones with charred logs and ash, 1.1 m', ['meadow', 'beach', 'forest_floor', 'settlement'], per100=0.02, spacing=60, lod0_to=18,
       cull=120, near=['tent', 'log_seat', 'shore', 'picnic_table'], note='a place for a flame and smoke effect at the origin, 0.15 m up')
def campfire_ring(b):
    k = 10
    for i in range(k):
        a = i * 2 * math.pi / k + b.rng.uniform(-0.1, 0.1)
        r = b.rng.uniform(0.09, 0.14)
        with b.at((0.46 * math.cos(a), 0.46 * math.sin(a), 0), (0, 0, b.rng.uniform(0, 360))):
            g = b.rng.uniform(0.6, 0.9)
            b.blob((0, 0, r * 0.25), (r, r * 0.8, r * 0.75), 'rock', n=7, m=2, noise=0.25, bottom=-0.4, tint=grad((g, g, g), (g * 0.45, g * 0.42, g * 0.4), 0.02, 0.16))
    n = b.n(10, 6)
    b.skin([ring((0, 0, 0.012), (0, 0, 1), 0.4, n=n), (0, 0, 0.05)], 'ash', planar=(0, 1), tint='#b9b6b0')
    for (yaw, tilt, L, r) in [(10, 14, 0.62, 0.055), (130, 18, 0.55, 0.05), (250, 12, 0.6, 0.045)] + ([(70, 4, 0.4, 0.035)] if b.hi() else []):
        with b.at((0, 0, 0.05), (0, -tilt, yaw)):
            b.cyl((-0.1, 0, 0), (L - 0.1, 0, 0), r * 0.8, 'ash', r1=r, n=b.n(7, 4), cap=(True, True), cap_cell='endgrain', S=0.5,
                  tint=['#6a6660', '#8a7460'], cap_tint=lin('#7a6a58'))


@asset('chopping_block', 'camp', 'a chopping block with an axe stuck in it and split wood beside, 0.8 m', ['settlement', 'forest_floor', 'meadow'], per100=0.02, spacing=50,
       lod0_to=14, cull=90, near=['shed', 'firewood_stack', 'tent', 'campfire'])
def chopping_block(b):
    n = b.n(12, 6)
    b.skin([ring((0, 0, 0), (0, 0, 1), 0.23, n=n), ring((0, 0, 0.2), (0, 0, 1), 0.215, n=n), ring((0, 0, 0.42), (0, 0, 1), 0.21, n=n)], 'bark', cap1=True,
           cap_cell='endgrain', S=0.5)
    with b.at((0.02, 0.0, 0.41), (0, -52, 30)):
        b.box((0.3, 0, 0.0), (0.6, 0.026, 0.036), 'planks_fresh', grain=0, S=0.7, tint='#c9a878')
        with b.at((0.02, 0, 0), (90, 0, 0)):
            b.extrude([(-0.07, -0.04), (0.035, -0.012), (0.035, 0.012), (-0.07, 0.05)], -0.014, 0.014, 'steel', tint='#b9bcc0')
    for (x, y, yaw, roll) in [(0.42, 0.1, 20, 0), (0.5, -0.12, -35, 90), (0.36, -0.3, 70, 180)][:3 if b.hi() else 1]:
        with b.at((x, y, 0.05), (roll, 0, yaw)):
            b.extrude([(-0.06, -0.045), (0.06, -0.045), (0.0, 0.06)], -0.17, 0.17, 'planks_fresh', end='endgrain', S=0.5, tint='#e0c9a0')


@asset('firewood_stack', 'camp', 'a stack of split firewood between stakes, 1.3 m', ['settlement', 'forest_floor'], per100=0.03, spacing=30, lod0_to=18, cull=130,
       near=['shed', 'house_wall', 'chopping_block'], align='upright')
def firewood_stack(b):
    for x in (-0.66, 0.66):
        for y in (-0.15, 0.15):
            b.box((x, y, 0), (0.05, 0.05, 0.85), 'planks_grey', bottom=True, grain=2, S=0.9, skip='-z')
    if b.hi():
        for row in range(5):
            cnt = 8
            for i in range(cnt):
                x = -0.56 + (i + 0.5 * (row % 2)) * (1.12 / cnt) + b.rng.uniform(-0.015, 0.015)
                z = 0.075 + row * 0.13
                r = b.rng.uniform(0.06, 0.075)
                a0 = b.rng.uniform(0, 360)
                pr = [(r * math.cos(math.radians(a0 + q)), r * math.sin(math.radians(a0 + q))) for q in ((0, 110, 235) if (i + row) % 3 else (0, 80, 180, 270))]
                with b.at((x, b.rng.uniform(-0.03, 0.03), z), (0, 0, 90)):
                    g = 0.8 + 0.2 * b.rng.random()
                    b.extrude([(-p[0], p[1]) for p in pr][::-1], -0.19, 0.19, 'bark' if (i + row) % 2 else 'planks_fresh', end='endgrain', S=0.5, tint=(g, g, g))
    else:
        b.box((0, 0, 0.01), (1.22, 0.38, 0.68), 'endgrain', bottom=True, skip='-z', grain=0, S=1.2)
        b.box((0, 0, 0.01), (1.2, 0.384, 0.68), 'endgrain', bottom=True, skip='-z+x-x+z', fit=True)


@asset('tent', 'camp', 'a khaki ridge tent, one flap tied back, guy lines and pegs, 2.3 m long', ['meadow', 'beach', 'forest_floor', 'airfield_apron'], per100=0.02, spacing=40,
       lod0_to=26, cull=260, near=['campfire', 'parked_aircraft', 'shore'], sway=0.25, align='upright',
       note='pilots camp under the wing: put it beside a parked aircraft at a grass strip')
def tent(b):
    khaki = '#a8a878'
    k = 7 if b.hi() else 3
    H, W, Lh = 1.25, 0.85, 1.15
    rows = []
    for i in range(k):
        t = i / (k - 1)
        y = -Lh + 2 * Lh * t
        sag = 0.06 * math.sin(t * math.pi)
        rows.append([(-W, y, 0.0), (-W * 0.52, y, H * 0.47 - sag * 0.8), (0, y, H - sag), (W * 0.52, y, H * 0.47 - sag * 0.8), (W, y, 0.0)])
    b.skin(rows, 'canvas', closed=False, tint=khaki, S=1.3, ds=True, sw=lambda P: 0.5 * np.clip(1 - np.abs(P[:, 1]) / Lh, 0, 1) * (P[:, 2] > 0.05))
    b.poly([(W, Lh, 0), (-W, Lh, 0), (0, Lh, H)], 'canvas', tint='#9a9a6c', ds=True)
    # the front: one flap closed, one rolled back
    b.poly([(-W, -Lh, 0), (0, -Lh, 0), (0, -Lh, H)], 'canvas', tint='#b0b080', ds=True)
    b.tube([(0.06, -Lh - 0.01, H * 0.96), (0.3, -Lh - 0.02, H * 0.6), (0.62, -Lh - 0.02, 0.28), (W - 0.03, -Lh - 0.01, 0.02)], [0.03, 0.05, 0.05, 0.03], 'canvas', n=b.n(6, 3),
           tint='#b6b688')
    b.poly([(-W * 0.97, -Lh + 0.02, 0.012), (W * 0.97, -Lh + 0.02, 0.012), (W * 0.97, Lh - 0.02, 0.012), (-W * 0.97, Lh - 0.02, 0.012)], 'canvas', tint='#5f6650', nup=True)
    b.poly([(0.0, -Lh + 0.03, 0.02), (W * 0.9, -Lh + 0.03, 0.02), (0.0, -Lh + 0.03, H * 0.93)], 'plain_dark', tint='#404038')
    for y in (-Lh, Lh):
        b.cyl((0, y * 1.005, 0), (0, y * 1.005, H + 0.09), 0.018, 'planks_fresh', n=b.n(6, 3), cap=(False, True), tint='#b99a6a')
    pegs = [(-W - 0.55, -Lh), (W + 0.55, -Lh), (-W - 0.55, Lh), (W + 0.55, Lh), (0, -Lh - 1.1), (0, Lh + 1.1), (-W - 0.55, 0), (W + 0.55, 0)]
    for i, (x, y) in enumerate(pegs):
        if b.lod and i > 5:
            continue
        top = (0, y / abs(y) * Lh if i in (4, 5) else y, H + 0.06) if i in (4, 5) else (math.copysign(W * 0.52, x), y, H * 0.47 - (0.05 if y == 0 else 0))
        bar(b, top, (x, y, 0.04), 0.005, 'rope', n=3, S=0.3)
        with b.at((x, y, 0), (0, math.copysign(20, x) if i not in (4, 5) else 0, 0)):
            b.box((0, 0, -0.02), (0.02, 0.02, 0.14), 'planks_fresh', bottom=True, skip='-z')
    if b.hi():
        # a bedroll inside the open half, a mug outside
        with b.at((0.42, -0.2, 0.11), (0, 0, 90)):
            b.cyl((-0.5, 0, 0), (0.5, 0, 0), 0.1, 'canvas', n=8, tint='#7a3a2a', cap=(True, True))
        b.lathe([(0.035, 0.0), (0.04, 0.085)], 'metal_paint', n=7, c=(1.1, -1.5, 0), tint='#3a5a8a')
        b.lathe([(0.04, 0.085), (0.034, 0.01), (0, 0.01)], 'plain_dark', n=7, c=(1.1, -1.5, 0), tint='#777777')


@asset('backpack', 'camp', 'a hiker\'s rucksack with a rolled mat, 0.6 m', ['meadow', 'beach', 'forest_floor', 'airfield_apron', 'settlement'], per100=0.03, spacing=20,
       lod0_to=12, cull=60, near=['tent', 'bench', 'parked_aircraft', 'picnic_table', 'campfire'])
def backpack(b):
    c1, c2 = '#b5562a', '#7a3a22'
    with b.at((0, 0, 0), (-8, 0, 0)):
        b.loft([(0, 0, 0.02), (0, 0, 0.12), (0, 0, 0.3), (0, 0, 0.44), (0, 0, 0.5)], [0.14, 0.17, 0.17, 0.15, 0.1], [0.09, 0.115, 0.12, 0.1, 0.06], 'canvas', n=b.n(10, 5),
               tint=c1, up=(0, 1, 0), tip1=0.03, cap0=True)
        b.box((0, -0.125, 0.1), (0.2, 0.06, 0.16), 'canvas', tint=c2, bottom=True, taper=(0.9, 0.8), skip='+y')
        if b.hi():
            b.box((0, -0.02, 0.47), (0.27, 0.2, 0.05), 'canvas', tint=c2, bottom=True, taper=(0.8, 0.8))
            for s in (-1, 1):
                b.tube([(s * 0.07, 0.1, 0.44), (s * 0.09, 0.15, 0.3), (s * 0.1, 0.12, 0.1)], 0.014, 'canvas', n=3, tint='#3a3a3a')
                b.box((s * 0.17, 0.0, 0.14), (0.03, 0.12, 0.16), 'canvas', tint=c2, bottom=True)
        with b.at((0, 0.0, 0.6), (0, 0, 0)):
            b.cyl((-0.2, 0, 0), (0.2, 0, 0), 0.065, 'canvas', n=b.n(9, 5), tint='#5f7a5a', cap=(True, True), cap_tint=lin('#4a604a'))


@asset('bucket', 'camp', 'a galvanised bucket, 0.3 m', HOME + ['beach', 'meadow'], per100=0.08, spacing=8, lod0_to=10, cull=40, near=['shed', 'well', 'rowboat', 'tent', 'hangar'])
def bucket(b):
    n = b.n(12, 6)
    g = '#b9bec2'
    b.lathe([(0.105, 0.0), (0.11, 0.012), (0.145, 0.27), (0.15, 0.28)], 'steel', n=n, tint=g)
    b.lathe([(0.15, 0.28), (0.14, 0.275), (0.105, 0.015), (0, 0.015)], 'steel', n=n, tint='#8a8e92')
    b.tube(arc((0, 0, 0.26), 0.15, 0, 180, k=b.n(8, 3), plane='xz'), 0.006, 'steel', n=3, tint='#555')
    with b.at((0, 0, 0)):
        pass


@asset('shed_small', 'camp', 'a red plank shed with a tin roof, a door and a window, 2.6 x 2 m', ['settlement', 'airfield_apron', 'meadow'], per100=0.01, spacing=60, lod0_to=40,
       cull=600, near=['apron_edge', 'field_edge', 'shore', 'house'], align='upright', note='the door faces -Y (glTF +Z)')
def shed_small(b):
    X, Y, hf, hb = 1.25, 0.95, 2.25, 1.95
    red = '#ffffff'
    # the walls
    b.panel((-X, -Y, 0.12), (2 * X, 0, 0), (0, 0, hf - 0.12), 'paint_red', size=1.1)
    b.panel((X, Y, 0.12), (-2 * X, 0, 0), (0, 0, hb - 0.12), 'paint_red', size=1.1)
    for s in (-1, 1):
        o = (s * X, -s * Y, 0.12)
        b.panel(o, (0, s * 2 * Y, 0), (0, 0, hb - 0.12), 'paint_red', size=1.1)
        pts = [(s * X, -s * Y, hb), (s * X, s * Y, hb), (s * X, -Y, hf)] if s > 0 else [(s * X, Y, hb), (s * X, -Y, hb), (s * X, -Y, hf)]
        b.poly(pts if s > 0 else pts, 'paint_red', uvr=(0, 0, 1, 0.25))
    # the plinth stones
    for x in (-X + 0.1, 0, X - 0.1):
        for y in (-Y + 0.1, Y - 0.1):
            b.box((x, y, 0), (0.34, 0.3, 0.13), 'rock', bottom=True, skip='-z+z', tint='#b9b6ac') if (b.hi() or x != 0) else None
    # the roof: tin on top, boards under, fascia
    sl = math.atan2(hf - hb, 2 * Y)
    with b.at((0, 0, (hf + hb) / 2 + 0.05), (math.degrees(sl) * -1, 0, 0)):
        L = 2 * Y / math.cos(sl) + 0.5
        b.panel((-X - 0.2, -L / 2, 0.0), (2 * X + 0.4, 0, 0), (0, L, 0), 'corrugated', size=1.0)
        b.poly([(-X - 0.2, -L / 2, -0.035), (-X - 0.2, L / 2, -0.035), (X + 0.2, L / 2, -0.035), (X + 0.2, -L / 2, -0.035)], 'planks_grey', tint='#7a7468')
        b.box((0, -L / 2, -0.03), (2 * X + 0.4, 0.025, 0.09), 'paint_white', grain=0, S=1.4)
        if b.hi():
            b.box((0, L / 2, -0.03), (2 * X + 0.4, 0.025, 0.09), 'paint_white', grain=0, S=1.4)
            for s in (-1, 1):
                b.box((s * (X + 0.2), 0, -0.03), (0.025, L, 0.09), 'paint_white', grain=1, S=1.4)
    # the door, its frame, a step
    b.box((-0.45, -Y - 0.02, 0.14), (0.82, 0.045, 1.9), 'door', bottom=True, fit=True, skip='+y')
    b.box((0.6, -Y - 0.012, 1.15), (0.56, 0.03, 0.56), 'glass', bottom=True, fit=True, skip='+y')
    if b.hi():
        for x in (-0.9, 0.0):
            b.box((x, -Y - 0.03, 0.12), (0.07, 0.05, 1.98), 'paint_white', bottom=True, grain=2, S=1.2)
        b.box((-0.45, -Y - 0.03, 2.04), (0.97, 0.05, 0.07), 'paint_white', bottom=True, grain=0, S=1.2)
        b.box((0.6, -Y - 0.05, 1.11), (0.66, 0.09, 0.035), 'paint_white', bottom=True, grain=0, S=1.2)
        for sx in (-1, 1):
            for sy in (-1, 1):
                b.box((sx * (X + 0.005), sy * (Y + 0.005), 0.12), (0.09, 0.09, (hf if sy < 0 else hb) - 0.12), 'paint_white', bottom=True, grain=2, S=1.2, skip='-z+z')
        b.box((-0.45, -Y - 0.3, 0), (1.0, 0.4, 0.1), 'planks_grey', bottom=True, grain=0, S=1.0, skip='-z')
        # a spade against the wall, a horseshoe over the door
        with b.at((1.0, -Y - 0.06, 0), (9, 0, 0)):
            b.cyl((0, 0, 0.3), (0, 0, 1.4), 0.016, 'planks_fresh', n=5, cap=(False, True))
            b.box((0, 0, 0.02), (0.17, 0.012, 0.3), 'steel', bottom=True, taper=(1.0, 1.0))
        b.tube(arc((-0.45, -Y - 0.03, 2.2), 0.05, 200, -20, k=5, plane='xz'), 0.008, 'metal_rust', n=3)


@asset('mailbox', 'camp', 'a dented green mailbox on a post, the flag up, 1.25 m', ['settlement', 'airfield_apron'], per100=0.02, spacing=40, lod0_to=14, cull=90,
       near=['track', 'gate', 'house', 'terminal'], align='upright')
def mailbox(b):
    b.box((0, 0, -0.05), (0.09, 0.09, 1.1), 'planks_grey', bottom=True, grain=2, S=1.1, skip='-z+z')
    b.box((0, -0.06, 1.02), (0.12, 0.4, 0.035), 'planks_grey', bottom=True, grain=1, S=0.6)
    k = b.n(8, 4)
    prof = [(-0.09, 0), (0.09, 0)] + [(0.09 * math.cos(a), 0.12 + 0.09 * math.sin(a)) for a in np.linspace(0, math.pi, k + 1)]
    with b.at((0, -0.06, 1.055), (0, 0, 90)):
        b.extrude(prof, -0.24, 0.24, 'metal_paint', tint='#3a6a4a', end='metal_paint')
        if b.hi():
            b.box((-0.245, 0, 0.19), (0.012, 0.03, 0.03), 'steel')
    with b.at((0.095, -0.1, 1.15), (0, 0, 0)):
        b.box((0, 0, 0.1), (0.008, 0.02, 0.22), 'metal_paint', tint='#b3261c')
        b.box((0, 0.045, 0.18), (0.008, 0.09, 0.06), 'metal_paint', tint='#b3261c')
    if b.hi():
        tuft(b, (0.1, 0.08, 0), 0.4, 0.35, k=2, tint='#a9c070')


@asset('bicycle', 'camp', 'an old black roadster bicycle on its stand, with a basket, 1.8 m', HOME + ['meadow'], per100=0.02, spacing=30, lod0_to=18, cull=110,
       near=['terminal', 'shed', 'hangar', 'house', 'bench', 'fence_section'], align='upright', note='or lean it on a wall or a fence: tilt it 12 degrees')
def bicycle(b):
    blk = '#2a2c30'
    R = 0.34
    with b.at((0, 0, 0), (0, 6, 0)):
        for y in (-0.55, 0.52):
            if b.hi():
                n = 16
                b.skin([ring((0, y, R), (1, 0, 0), r, n=n) for r in ()] or
                       [[(x, y + rr * math.cos(a), R + rr * math.sin(a)) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)] for x, rr in
                        ((-0.016, R - 0.022), (0, R), (0.016, R - 0.022), (0, R - 0.04), (-0.016, R - 0.022))], 'plain_dark', tint='#3a3a3a')
            b._add([(0, y - R, 0), (0, y + R, 0), (0, y + R, 2 * R), (0, y - R, 2 * R)], [([0, 1, 2, 3], [(0, 0), (1, 0), (1, 1), (0, 1)])], 'spoke_wheel')
        seat = (0, 0.2, 0.86); bb = (0, 0.05, 0.3); head = (0, -0.42, 0.88); rear = (0, 0.52, R); front = (0, -0.55, R)
        n = b.n(5, 3)
        for p0, p1, r in ((bb, (0, 0.24, 0.9), 0.016), (bb, (0, -0.4, 0.78), 0.018), ((0, 0.2, 0.84), (0, -0.41, 0.9), 0.016), ((0, -0.4, 0.74), (0, -0.44, 1.0), 0.02)):
            bar(b, p0, p1, r, tint=blk, n=n)
        for s in (-1, 1):
            bar(b, (s * 0.02, 0.05, 0.3), (s * 0.05, 0.52, R), 0.01, tint=blk, n=3)
            bar(b, (s * 0.02, 0.2, 0.82), (s * 0.05, 0.52, R), 0.009, tint=blk, n=3)
            b.tube([(s * 0.03, -0.41, 0.76), (s * 0.045, -0.5, 0.55), (s * 0.05, -0.55, R)], 0.011, 'metal_paint', tint=blk, n=3)
            if b.hi():
                # the pedals and cranks
                bar(b, (s * 0.06, 0.05, 0.3), (s * 0.06, 0.05 + s * 0.16, 0.3 - s * 0.05), 0.008, 'steel', n=3)
                b.box((s * 0.1, 0.05 + s * 0.16, 0.3 - s * 0.05), (0.08, 0.06, 0.018), 'plain_dark', tint='#555')
        # handlebar, saddle, mudguards, rack, stand, basket
        b.tube([(-0.26, -0.3, 1.0), (-0.24, -0.42, 1.02), (0, -0.46, 1.0), (0.24, -0.42, 1.02), (0.26, -0.3, 1.0)], 0.011, 'steel', n=b.n(4, 3))
        b.loft([(0, 0.34, 0.92), (0, 0.24, 0.93), (0, 0.1, 0.92)], [0.085, 0.07, 0.025], [0.03, 0.03, 0.02], 'canvas', n=b.n(6, 4), tint='#5a3a24', tip0=0.02, tip1=0.03)
        if b.hi():
            for y, a0, a1 in ((0.52, -10, 170), (-0.55, 20, 190)):
                pts = [(0, y + (R + 0.03) * math.cos(math.radians(a)), R + (R + 0.03) * math.sin(math.radians(a))) for a in np.linspace(a0, a1, 8)]
                b.skin([[(-0.03, p[1], p[2]), (0, p[1] * 1.0, p[2] + 0.008), (0.03, p[1], p[2])] for p in pts][::-1], 'metal_paint', closed=False, tint=blk, ds=True)
            b.box((0, 0.6, 0.74), (0.14, 0.36, 0.012), 'metal_paint', tint=blk)
            for s in (-1, 1):
                bar(b, (s * 0.06, 0.74, 0.74), (s * 0.05, 0.52, R), 0.006, tint=blk, n=3)
            bar(b, (0.03, 0.2, 0.3), (0.19, 0.3, 0.0), 0.008, 'steel', n=3)
            with b.at((0, -0.62, 0.88)):
                for (p, q, w, h) in (((0, -0.11, 0), 0, 0.3, 0.2), ((0, 0.11, 0), 0, 0.3, 0.2), ((-0.15, 0, 0), 90, 0.22, 0.2), ((0.15, 0, 0), 90, 0.22, 0.2)):
                    b.card(p, w, h, 'net', yaw=q, tint='#c9b99a', uvr=(0, 0, 1, 0.66))
                b.box((0, 0, 0), (0.3, 0.22, 0.01), 'nest', tint='#c9b99a')


@asset('tyre_stack', 'camp', 'old tyres: two stacked, one leaning, 0.9 m', HOME + ['beach'], per100=0.04, spacing=15, lod0_to=16, cull=110, near=['hangar', 'shed', 'wreck', 'jetty'])
def tyre_stack(b):
    def tyre(c, r=(0, 0, 0), R=0.33):
        with b.at(c, r):
            prof = [(R * 0.6, 0.02), (R * 0.82, -0.005), (R, 0.03), (R, 0.15), (R * 0.82, 0.185), (R * 0.6, 0.16)] if b.hi() else [(R * 0.6, 0.0), (R, 0.02), (R, 0.16), (R * 0.6, 0.18)]
            b.lathe(prof, 'tyre_tread', n=b.n(14, 7), vs=[0, 0.2, 0.35, 0.65, 0.8, 1] if b.hi() else [0, 0.3, 0.7, 1], tint='#bbbbbb')
            b.lathe([prof[-1], (R * 0.62, 0.09), prof[0]], 'plain_dark', n=b.n(14, 7), tint='#444')
    tyre((0, 0, 0.0)); tyre((0.03, 0.02, 0.18), (0, 0, 40))
    tyre((0.52, 0.0, 0.3), (0, 68, 10), R=0.3)
    if b.hi():
        tuft(b, (-0.3, -0.25, 0), 0.4, 0.3, k=2, tint='#a9c070')


@asset('fire_extinguisher', 'airfield', 'a red fire extinguisher on a low stand, 0.65 m', FIELD, per100=0.05, spacing=20, lod0_to=12, cull=60, near=['fuel', 'hangar', 'parking_spot'],
       align='upright')
def fire_extinguisher(b):
    n = b.n(10, 5)
    b.box((0, 0, 0), (0.28, 0.28, 0.03), 'metal_paint', bottom=True, skip='-z', tint='#e3b21c')
    b.lathe([(0.075, 0.03), (0.08, 0.05), (0.08, 0.46), (0.05, 0.54), (0.028, 0.56), (0.028, 0.6)], 'metal_paint', n=n, tint='#b3221a')
    b.lathe([(0.028, 0.6), (0, 0.6)], 'steel', n=n)
    b.box((0, -0.03, 0.62), (0.03, 0.13, 0.02), 'plain_dark', tint='#444')
    b.tube([(0, 0.03, 0.59), (0.06, 0.07, 0.56), (0.09, 0.05, 0.4), (0.085, 0.03, 0.25)], 0.011, 'plain_dark', n=b.n(4, 3), tint='#444')
    if b.hi():
        b.lathe([(0.082, 0.3), (0.082, 0.4)], 'plain_white', n=n, tint='#e9e6dc')


# ---------------------------------------------------------------- wrecks
def grass_round(b, spots, tint='#a9b878'):
    for (x, y, s) in spots:
        tuft(b, (x, y, 0), 0.6 * s, 0.5 * s, k=2, tint=tint)


@asset('wreck_car', 'wreck', 'a rusted-out old pickup truck, sunk on flat tyres, grass growing round it, 4.3 m', ['settlement', 'meadow', 'airfield_apron'], per100=0.004,
       spacing=300, lod0_to=40, cull=500, near=['field_edge', 'shed', 'hangar_back'], note='an original design, no make; one per strip at most')
def wreck_car(b):
    rust = 'metal_rust'
    paint = '#6f9a94'
    W = 0.82
    with b.at((0, 0, -0.06), (1.5, 0, -90)):
        # (in this frame +X is the truck's nose; the profile is drawn in Y (length) after the turn below)
        with b.at((0, 0, 0), (0, 0, 90)):
            # the extrusion runs along local X = the truck's width; its profile is (length, height), nose at -length
            body = [(-2.1, 0.42), (-2.15, 0.62), (-2.1, 0.9), (-1.05, 1.02), (-0.95, 1.05), (0.62, 1.05), (0.62, 0.95), (2.05, 0.95), (2.1, 0.42), (1.2, 0.36), (-1.2, 0.36)]
            b.extrude([(-y, z) for y, z in body], -W, W, 'drum_side', tint=paint, S=4.0, end='drum_side')
            cab = [(-0.9, 1.05), (-0.5, 1.6), (0.45, 1.64), (0.6, 1.05)]
            b.extrude([(-y, z) for y, z in cab], -W * 0.93, W * 0.93, 'metal_rust', tint='#c9b0a0', end='metal_rust', skip=(3,) if False else ())
            # glassless windows: dark panels just proud of the cab
            for s in (-1, 1):
                pts = [(s * (W * 0.93 + 0.004), 0.82, 1.1), (s * (W * 0.93 + 0.004), 0.52, 1.52), (s * (W * 0.93 + 0.004), -0.38, 1.55), (s * (W * 0.93 + 0.004), -0.5, 1.1)]
                b.poly(pts[::-s], 'plain_dark', tint='#3a3a38')
            b.poly([(-W * 0.82, 0.86 + 0.004, 1.12), (W * 0.82, 0.86 + 0.004, 1.12), (W * 0.82, 0.55 + 0.004, 1.53), (-W * 0.82, 0.55 + 0.004, 1.53)][::-1], 'plain_dark',
                   tint='#44443f')
            b.poly([(-W * 0.6, -0.575, 1.2), (W * 0.6, -0.575, 1.2), (W * 0.6, -0.49, 1.5), (-W * 0.6, -0.49, 1.5)], 'plain_dark', tint='#3a3a38')
            # the bed: an open box behind the cab
            b.box((0, -1.33, 0.955), (2 * W - 0.1, 1.36, 0.02), 'planks_grey', tint='#8a8478', skip='-z')
            for s in (-1, 1):
                b.box((s * (W - 0.03), -1.33, 0.95), (0.05, 1.42, 0.36), 'drum_side', tint=paint, bottom=True, grain=1, S=1.42, skip='-z')
            b.box((0, -2.03, 0.95), (2 * W, 0.05, 0.36), 'drum_side', tint=paint, bottom=True, grain=0, S=1.7, skip='-z')
            # the nose: grille, lamps, bumpers
            b.poly([(-0.5, 2.146, 0.5), (0.5, 2.146, 0.5), (0.45, 2.122, 0.86), (-0.45, 2.122, 0.86)][::-1], 'corrugated', tint='#6a6058')
            for s in (-1, 1):
                b.cyl((s * 0.64, 2.1, 0.74), (s * 0.64, 2.17, 0.74), 0.09, 'steel', n=b.n(9, 5), cap=(False, True), tint='#8a8a86', cap_tint=lin('#2a2a2a'))
            b.box((0, 2.2, 0.42), (2 * W + 0.1, 0.07, 0.12), 'steel', tint='#9a8a7a', grain=0, S=1.8)
            if b.hi():
                b.box((0, -2.1, 0.42), (2 * W + 0.06, 0.06, 0.1), 'steel', tint='#9a8a7a', grain=0, S=1.8)
                for s in (-1, 1):
                    b.box((s * (W + 0.08), 0.0, 0.42), (0.16, 1.4, 0.035), 'metal_rust', grain=1, S=1.4)
                    # the mudguards over the front wheels
                    b.skin([[(s * (W - 0.02), 1.35 + 0.5 * math.cos(a), 0.44 + 0.5 * math.sin(a)), (s * (W + 0.12), 1.35 + 0.48 * math.cos(a), 0.44 + 0.46 * math.sin(a))][::s]
                            for a in np.linspace(0.15, math.pi - 0.15, 7)], 'drum_side', closed=False, tint=paint, ds=True, along=[0.5] * 7 if False else None)
                # the door seams and handles
                for s in (-1, 1):
                    b.box((s * (W + 0.006), 0.0, 0.92), (0.012, 0.1, 0.025), 'steel')
            # the wheels: three left, flat; the fourth corner sits on a block
            for (x, y, on) in ((-1, 1.35, True), (1, 1.35, True), (-1, -1.3, True), (1, -1.3, False)):
                if on:
                    wheel(b, (x * (W - 0.03), y, 0.36), 0.36, 0.22, n=12, yaw=0, lean=x * 4, disc_tint=lin('#b09a88'))
                else:
                    b.box((x * (W - 0.1), y, 0.06), (0.3, 0.26, 0.3), 'planks_grey', bottom=True, skip='-z')
                    b.cyl((x * (W - 0.12), y, 0.42), (x * (W - 0.02), y, 0.42), 0.14, 'metal_rust', n=b.n(8, 5), cap=(True, True))
    grass_round(b, [(0.95, 1.2, 1.2), (-0.95, -0.6, 1.3), (1.0, -1.5, 1.0), (-1.0, 1.7, 1.0)] + ([(0.9, 0.2, 0.9), (-0.9, 0.6, 1.1), (0.3, 2.3, 0.9)] if b.hi() else []))


@asset('wreck_tractor', 'wreck', 'an abandoned rusty tractor with a missing front wheel, 3 m', ['settlement', 'meadow', 'airfield_apron'], per100=0.004, spacing=300, lod0_to=40,
       cull=500, near=['field_edge', 'shed', 'hangar_back'], note='an original design, no make; one per strip at most')
def wreck_tractor(b):
    red = '#a8442e'
    with b.at((0, 0, 0), (0, 0, 0)):
        # the bonnet: an arch pushed along the length (-Y is the nose)
        k = b.n(8, 4)
        arch = [(-0.24, 0.0), (0.24, 0.0), (0.24, 0.26)] + [(0.24 * math.cos(a), 0.26 + 0.16 * math.sin(a)) for a in np.linspace(0, math.pi, k + 1)][1:-1] + [(-0.24, 0.26)]
        with b.at((0, -0.2, 0.78), (0, 0, 90)):
            b.extrude([(-y, z) for y, z in arch][::-1], -1.15, 0.3, 'drum_side', tint=red, end='corrugated', S=1.6)
        b.box((0, -0.3, 0.5), (0.3, 1.9, 0.28), 'metal_rust', bottom=True, grain=1, S=1.9)
        # the rear axle and the big wheels
        b.cyl((-0.62, 0.75, 0.66), (0.62, 0.75, 0.66), 0.11, 'metal_rust', n=b.n(8, 4), cap=(False, False))
        for s in (-1, 1):
            wheel(b, (s * 0.72, 0.75, 0.64), 0.66, 0.3, n=16, lean=s * 2, disc_tint=lin('#c98a6a'))
            # the mudguards
            ang = np.linspace(-0.2, math.pi * 0.62, b.n(8, 4))
            b.skin([[(s * 0.52, 0.75 + 0.74 * math.cos(a), 0.64 + 0.74 * math.sin(a)), (s * 0.9, 0.75 + 0.74 * math.cos(a), 0.64 + 0.74 * math.sin(a))][::s] for a in ang],
                   'drum_side', closed=False, tint=red, ds=True)
        # the front axle: one wheel on, one lying in the grass
        b.box((0, -1.2, 0.34), (1.1, 0.08, 0.08), 'metal_rust', grain=0, S=1.1)
        b.box((0, -1.2, 0.36), (0.12, 0.12, 0.2), 'metal_rust', bottom=True)
        wheel(b, (-0.6, -1.2, 0.31), 0.31, 0.16, n=12, disc_tint=lin('#c98a6a'))
        b.box((0.5, -1.2, 0), (0.24, 0.24, 0.3), 'planks_grey', bottom=True, skip='-z')
        with b.at((1.15, -1.6, 0.09), (0, 90, 25)):
            wheel(b, (0, 0, 0), 0.31, 0.16, n=12, disc_tint=lin('#c98a6a'))
        # the seat, the steering wheel, the exhaust
        b.tube([(0, 0.5, 0.78), (0, 0.72, 1.0), (0, 0.86, 1.08)], 0.02, 'metal_rust', n=b.n(4, 3))
        b.skin([[(-0.2 + 0.4 * j / 4, 0.9 + 0.2 * (i / 2) - 0.02 * abs(j - 2), 1.08 + 0.16 * (i / 2) ** 2 + 0.03 * abs(j - 2)) for j in range(5)] for i in range(3)], 'metal_rust',
               closed=False, ds=True, tint='#b9a090')
        b.tube([(0, 0.1, 1.05), (0, 0.4, 1.36)], 0.016, 'steel', n=b.n(4, 3), tint='#6a6058')
        with b.at((0, 0.42, 1.38), (-52, 0, 0)):
            b.tube(arc((0, 0, 0), 0.19, 0, 360, k=b.n(12, 6), plane='xy'), 0.014, 'plain_dark', n=b.n(4, 3), tint='#555')
            if b.hi():
                for a in (0, 120, 240):
                    bar(b, (0, 0, 0), (0.19 * math.cos(math.radians(a)), 0.19 * math.sin(math.radians(a)), 0), 0.008, 'steel', n=3)
        b.cyl((0.14, -0.7, 1.18), (0.14, -0.7, 1.75), 0.03, 'metal_rust', n=b.n(7, 4), cap=(False, True), cap_tint=lin('#1a1a1a'))
        if b.hi():
            b.cyl((-0.1, -1.0, 1.2), (-0.1, -1.0, 1.26), 0.05, 'steel', n=7, cap=(False, True))
            for s in (-1, 1):
                b.cyl((s * 0.14, -1.36, 0.95), (s * 0.14, -1.4, 0.95), 0.06, 'steel', n=7, cap=(False, True), cap_tint=lin('#d9d6c8'))
            b.box((0, 1.25, 0.5), (0.5, 0.3, 0.06), 'metal_rust', grain=1)
    grass_round(b, [(0.9, 0.2, 1.3), (-0.95, -0.4, 1.2), (0.3, -1.7, 1.0), (-0.9, 1.4, 1.1)] + ([(1.2, -1.3, 1.0), (0.0, 1.6, 1.2), (-0.3, -0.5, 0.8)] if b.hi() else []), '#9fb070')

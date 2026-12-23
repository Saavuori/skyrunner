# Sky Runner VR cockpit: the Twin Runner (blue light twin, counter-rotating engines). A little more upmarket: a
# satin charcoal panel with doubled engine gauges, a six-lever quadrant, leather-trimmed seats and door panels,
# a leather-wrapped yoke, the flap lever and its indicator on the pedestal, and a fuel selector for each engine.
import math
import numpy as np
from mathutils import Matrix, Vector
import cockpit_common as C
import cockpit_build as B
import cockpit_runner as RN
import cockpit_spec as S

AC = 'twin'


def quadrant(ctx):
    u, v = ctx.L['quadrant']
    lev = []
    for i, (nm, kind) in enumerate((('THROTTLE', 'throttle'), ('PROP', 'prop'), ('MIXTURE', 'mixture'))):
        for j, s in enumerate(('L', 'R')):
            lev.append((f'{nm}_{s}', kind, -0.0675 + 0.027 * (2 * i + j)))
    B.quadrant(ctx, B.plate_frame(u, v, 0), lev, w=0.165)


def pedestal(ctx):
    RN.pedestal(ctx, fuel=False)
    # the twin's flap lever and, under it, the flap indicator on a side block right of the pedestal. The block stands out
    # 4 cm past the pedestal's aft face and the lever is on top, so a 180 cm pilot reaches it (docs/CABIN.md in skyrunnerVR)
    Ya = 1.76
    OUT, ZL, ZG = 0.07, -0.16, -0.279    # how much deeper than flush; the lever's and the indicator's height
    Yb = Ya + 0.03 - OUT                 # the blocks' face
    # move the trim gauge left: done in RN.pedestal at x 0; put the flap gauge to the right on a side block
    V, F = C.rbox((0.075, 0.06 + OUT, 0.1325), 0.008, 2)
    ctx.add('PD_flapblock', V + (0.095, Yb + 0.03 + OUT / 2, ZG), F, 'panel')
    Mg = RN.frame((0.095, Yb - 0.0005, ZG), (1, 0, 0), (0, 0, 1), (0, -1, 0))
    B.gauge(ctx, 'FLAP', 'FLAP', Mg)
    # flap selector lever: a short lever with an airfoil knob in a gated slot, pivot about X
    V, F = C.rbox((0.075, 0.06 + OUT, 0.09), 0.008, 2)
    ctx.add('PD_flapleverblock', V + (0.095, Yb + 0.03 + OUT / 2, ZL), F, 'panel')
    V, F = C.rbox((0.008, 0.004, 0.06), 0.002, 1)
    ctx.add('PD_flapgate', V + (0.095, Yb - 0.0005, ZL), F, 'black')
    Mp = Matrix.Translation((0.095, Yb + 0.02, ZL))
    Vs, Fs = C.tube([(0, 0, 0), (0, -0.07, 0)], 0.003, seg=10)
    Vk, Fk = C.rbox((0.03, 0.012, 0.016), 0.005, 3)
    Vk = Vk + (0, -0.074, 0)
    V, F = C.merge((Vs, Fs), (Vk, Fk))
    o = ctx.add('CTL_FLAP', V, F, ['chrome', 'white'], mi=[0] * len(Fs) + [1] * len(Fk), slot='Controls', parent=ctx.root, local=Mp)
    C.drive(o, [dict(kind='rotate', axis=[1, 0, 0], input='flap_select', unit='0 UP, 1 10°, 2 30° (web flapPos)', rest_deg=-18.0,
                     deg_per_unit=18.0, min=0, max=2, note='the knob moves down the gate for more flap')])
    ctx.moving.append(o)
    Ml = RN.frame((0.095, Yb - 0.0005, ZL - 0.055), (1, 0, 0), (0, 0, 1), (0, -1, 0))
    B.placard(ctx, 'flapsw', Ml, 0.022, 0.03, d=0.0004, scale=0.8)


def fuel_selectors(ctx):
    # one selector per engine on a base plate on the floor aft of the pedestal
    V, F = C.rbox((0.15, 0.10, 0.008), 0.003, 2)
    ctx.add('PD_fuelbase', V + (0, 1.63, B.FLOOR + 0.004), F, 'panel')
    for s, x in (('L', -0.034), ('R', 0.034)):
        Mf = RN.frame((x, 1.64, B.FLOOR + 0.008), (1, 0, 0), (0, 1, 0), (0, 0, 1))
        B.fuel_selector(ctx, Mf, name=f'CTL_FUELSEL_{s}', inp=f'fuel_selector_{s.lower()}', unit='0 ON, 1 OFF, 2 X-FEED',
                        cw=(0, 180, 90), scale=0.5)
    Mf = RN.frame((0, 1.595, B.FLOOR + 0.0085), (1, 0, 0), (0, 1, 0), (0, 0, 1))
    B.placard(ctx, 'engine', Mf, 0, 0, d=0.0004, scale=0.9)


def build():
    ctx = B.Ctx(AC)
    B.shell(ctx)
    B.door_panels(ctx, 'leather')
    B.overhead(ctx)
    B.panel(ctx)
    B.glareshield(ctx)
    B.all_gauges(ctx)
    B.radios(ctx)
    B.switches(ctx)
    B.ignition(ctx)
    B.compass(ctx)
    RN.panel_placards(ctx, extra=[('vmc', 0.40, 0.215), ('gearwarn', 0.455, -0.205)])
    quadrant(ctx)
    pedestal(ctx)
    fuel_selectors(ctx)
    B.yokes(ctx, 'twin')
    B.pedals(ctx)
    RN.seats(ctx, 'leather', '3pt')
    B.glass_from_exterior(ctx)
    return ctx

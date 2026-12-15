# Sky Runner VR cockpit: the Sky Runner (red starter, high-wing four-seat tourer). Clean and tidy: dark grey wrinkle
# panel, light grey sidewalls, blue-grey cloth seats, a centre pedestal with the trim wheel and a lever quadrant.
import math
import numpy as np
from mathutils import Matrix, Vector
import cockpit_common as C
import cockpit_build as B
import cockpit_spec as S

AC = 'runner'


def frame(o, x, y, z):
    """a plate frame (columns x, y, z axes) at origin o"""
    M = np.eye(4); M[:3, 0] = x; M[:3, 1] = y; M[:3, 2] = z; M[:3, 3] = o
    return Matrix(M.tolist())


def panel_placards(ctx, extra=()):
    Mf = B.plate_frame(0, 0, 0)
    for name, u, v in [('va', -0.29, 0.213), ('fuel', 0.30, 0.214), ('reg', 0.415, 0.090), ('nosmoke', 0.415, 0.066),
                       ('elt', -0.468, 0.102), ('category', 0.30, -0.198), ('serial', 0.455, -0.225),
                       ('mastercaution', -0.36, -0.150)] + list(extra):
        B.placard(ctx, name, Mf, u, v)
    # cabin heat and cabin air push-pull knobs, lower left
    for name, u in (('cabinheat', -0.47), ('cabinair', -0.40)):
        B.placard(ctx, name, Mf, u, -0.222)
        W = lambda V: B.frame_world(B.plate_frame(u, -0.200, 0), V)
        V, F = C.lathe([(0, 0), (0.006, 0), (0.006, 0.003), (0, 0.003)], 6)
        ctx.add(f'KN_{name}_nut', W(V), F, 'metal')
        V, F = C.tube([(0, 0, 0), (0, 0, 0.012)], 0.0025, seg=8)
        ctx.add(f'KN_{name}_rod', W(V), F, 'chrome')
        V, F = B.knurl(0.011, 0.012, 14, depth=0.001)
        ctx.add(f'KN_{name}_knob', W(V + (0, 0, 0.012)), F, 'knob')


def pedestal(ctx, fuel=True):
    Yf, Ya, Zt = 1.92, 1.76, -0.065
    V, F = C.rbox((0.13, Yf - Ya, Zt - B.FLOOR), 0.012, 3)
    ctx.add('PD_body', V + (0, (Yf + Ya) / 2, (Zt + B.FLOOR) / 2), F, 'panel')
    # trim wheel in a slot in the aft face, the indicator above it, the label below
    V, F = C.rbox((0.026, 0.006, 0.16), 0.003, 1)
    ctx.add('PD_trimslot', V + (0, Ya - 0.001, -0.335), F, 'black')
    B.trim_wheel(ctx, (0, Ya + 0.036, -0.335), radius=0.070)
    Mf = frame((0, Ya, -0.175), (1, 0, 0), (0, 0, 1), (0, -1, 0))
    B.gauge(ctx, 'TRIM', 'TRIM', Mf)
    Mf2 = frame((0, Ya - 0.0005, -0.428), (1, 0, 0), (0, 0, 1), (0, -1, 0))
    B.placard(ctx, 'trimlab', Mf2, 0, 0, d=0.0002, scale=0.95)
    if not fuel:
        return
    # fuel selector on the floor just aft of the pedestal
    V, F = C.rbox((0.11, 0.11, 0.008), 0.003, 2)
    ctx.add('PD_fuelbase', V + (0, 1.64, B.FLOOR + 0.004), F, 'panel')
    Mf3 = frame((0, 1.64, B.FLOOR + 0.008), (1, 0, 0), (0, 1, 0), (0, 0, 1))
    B.fuel_selector(ctx, Mf3)


def seats(ctx, style='vinyl', belts='3pt', rear=True):
    B.seat(ctx, 'ST_pilot', -0.29, 1.20, 'front', style, belts)
    B.seat(ctx, 'ST_copilot', 0.29, 1.20, 'front', style, belts)
    if rear:
        B.seat(ctx, 'ST_rearL', -0.27, 0.05, 'rear', style, 'lap')
        B.seat(ctx, 'ST_rearR', 0.27, 0.05, 'rear', style, 'lap')


def build():
    ctx = B.Ctx(AC)
    B.shell(ctx)
    B.door_panels(ctx, 'vinyl')
    B.overhead(ctx)
    B.panel(ctx)
    B.glareshield(ctx)
    B.all_gauges(ctx)
    B.radios(ctx)
    B.switches(ctx)
    B.ignition(ctx)
    B.compass(ctx)
    panel_placards(ctx)
    B.quadrant_panel(ctx)
    B.flap_switch(ctx)
    pedestal(ctx)
    B.yokes(ctx, 'runner')
    B.pedals(ctx)
    seats(ctx)
    B.glass_from_exterior(ctx)
    return ctx

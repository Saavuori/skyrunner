# Sky Runner VR cockpit: the Bush Runner (orange, rugged high-wing bush plane). Utilitarian and worn: olive-grey
# painted panel with chipped edges, push-pull engine controls, control sticks, a Johnson-bar flap lever and the trim
# wheel on a floor tunnel, painted-metal door panels, four-point harnesses, and a bare cargo floor with tie-downs
# where the rear seats would be.
import math
import numpy as np
from mathutils import Matrix, Vector
import cockpit_common as C
import cockpit_build as B
import cockpit_runner as RN
import cockpit_spec as S

AC = 'bush'
TUN_Y = (0.55, 1.80)       # the floor tunnel between the front seats (Blender Y)
TUN_W, TUN_H = 0.15, 0.13


def plungers(ctx):
    """push-pull throttle (black, big), prop (blue, crowned) and mixture (red, ribbed) knobs on the lower panel"""
    u0, du, v = ctx.L['plungers']
    for i, (nm, kind) in enumerate((('THROTTLE', 'throttle'), ('PROP', 'prop'), ('MIXTURE', 'mixture'))):
        u = u0 + i * du
        Mf = B.plate_frame(u, v, 0)
        W = lambda V: B.frame_world(Mf, V)
        V, F = C.lathe([(0, 0), (0.0085, 0), (0.0085, 0.0025), (0.0072, 0.0035), (0, 0.0035)], 6)
        ctx.add(f'PP_{nm}_nut', W(V), F, 'metal')
        V, F = C.lathe([(0.0042, 0.0035), (0.0042, 0.006), (0.0036, 0.0068)], 16, cap0=False, cap1=False)
        ctx.add(f'PP_{nm}_bush', W(V), F, 'steel')
        # the moving part: shaft out of the bushing and the knob; rest = full in (the knob touching the bushing)
        Ls = 0.012
        Vs, Fs = C.tube([(0, 0, -0.03), (0, 0, Ls)], 0.0032 if nm == 'THROTTLE' else 0.0026, seg=12)
        Vk, Fk, zk = B.lever_knob(kind)
        if nm == 'THROTTLE':
            Vk = Vk * (1.25, 1.25, 1.0)
        Vk = Vk + (0, 0, Ls)
        V, F = C.merge((Vs, Fs), (Vk, Fk))
        mi = [0] * len(Fs) + [1] * len(Fk)
        Mi = Mf @ B.SWAP
        o = ctx.add(f'CTL_{nm}', B.plate_to_local(V), F, ['chrome', zk], mi=mi, slot='Controls', parent=ctx.root, local=Mi)
        inp, unit = B.LEVER_INPUT[nm]
        C.drive(o, [dict(kind='translate', axis=[0, 0, 1], input=inp, unit=unit, rest_m=0.055, m_per_unit=-0.055, min=0, max=1,
                         note='push-pull: pulled out 55 mm towards the pilot at 0, pushed fully in at 1')])
        ctx.moving.append(o)
    B.placard(ctx, 'plungerlab', B.plate_frame(0, 0, 0), u0 + du, v - 0.022, scale=0.9)


def tunnel(ctx):
    """the floor tunnel: carpeted box between the seats with the trim wheel and its indicator, the flap lever and the
    fuel selector"""
    y0, y1 = TUN_Y
    z1 = B.FLOOR + TUN_H
    V, F = C.rbox((TUN_W, y1 - y0, TUN_H), 0.02, 3)
    ctx.add('TN_body', V + (0, (y0 + y1) / 2, B.FLOOR + TUN_H / 2), F, 'tunnel')
    # a scuffed aluminium cap strip along the top
    V, F = C.rbox((TUN_W - 0.03, y1 - y0 - 0.04, 0.004), 0.0015, 1)
    ctx.add('TN_cap', V + (0, (y0 + y1) / 2, z1 + 0.001), F, 'metal')
    for k in range(10):
        V, F = B.screw(0.0018)[0]
        for sx in (-1, 1):
            ctx.add(f'TN_screw{k}{sx:+d}', V + (sx * (TUN_W / 2 - 0.022), y0 + 0.04 + k * (y1 - y0 - 0.08) / 9, z1 + 0.003), F, 'steel')
    # trim wheel through a slot in the top, its indicator on the sloped front block
    V, F = C.rbox((0.03, 0.17, 0.006), 0.002, 1)
    ctx.add('TN_trimslot', V + (0, 1.34, z1 + 0.0035), F, 'black')
    B.trim_wheel(ctx, (0, 1.34, z1 - 0.025), radius=0.072, width=0.018)
    Mf = RN.frame((0, 1.52, z1 + 0.004), (1, 0, 0), (0, 1, 0), (0, 0, 1))
    B.placard(ctx, 'trimlab', Mf, 0, -0.105, d=0.0004, scale=0.9)
    # indicator: a small block on the tunnel ahead of the wheel, face tilted towards the pilot
    V, F = C.rbox((0.075, 0.07, 0.05), 0.008, 2)
    ctx.add('TN_gaugeblock', V + (0, 1.58, z1 + 0.025), F, 'panel')
    t = math.radians(50)
    Mg = RN.frame((0, 1.545, z1 + 0.032), (1, 0, 0), (0, math.sin(t), math.cos(t)), (0, -math.cos(t), math.sin(t)))
    B.gauge(ctx, 'TRIM', 'TRIM', Mg)
    # fuel selector on the front of the tunnel top
    Mf = RN.frame((0, 1.70, z1 + 0.004), (1, 0, 0), (0, 1, 0), (0, 0, 1))
    B.fuel_selector(ctx, Mf, scale=0.85)
    # Johnson-bar flap lever: pivots on the tunnel's left side, lies forward at UP and is pulled up for flap
    piv = Vector((-TUN_W / 2 - 0.012, 1.02, z1 - 0.02))
    V, F = C.rbox((0.012, 0.07, 0.05), 0.004, 2)
    ctx.add('TN_flapbracket', V + tuple(piv) + (0.004, 0, 0), F, 'steel')
    path = B._catmull([(0, 0, 0), (0, 0.14, 0.035), (0, 0.30, 0.05), (0, 0.40, 0.058)], 6)
    Vl, Fl = C.tube(path, 0.0085, seg=12)
    grip = B._catmull([(0, 0.40, 0.058), (0, 0.46, 0.062), (0, 0.52, 0.064)], 4)
    Vg, Fg = C.tube(grip, 0.0145, seg=16, rfun=lambda t: (0.0145, 0.013))
    Vb, Fb = C.lathe([(0, 0), (0.006, 0), (0.006, 0.008), (0, 0.009)], 12)
    Vb = Vb @ C.rot('X', -math.pi / 2).T + (0, 0.522, 0.064)
    V, F = C.merge((Vl, Fl), (Vg, Fg), (Vb, Fb))
    mi = [0] * len(Fl) + [1] * len(Fg) + [2] * len(Fb)
    # it points aft from the pivot (towards the pilot)
    V = V * (1, -1, 1)
    F = [tuple(reversed(f)) for f in F]
    o = ctx.add('CTL_FLAP', V, F, ['steel', 'grip', 'chrome'], mi=mi, slot='Controls', parent=ctx.root, local=Matrix.Translation(piv))
    C.drive(o, [dict(kind='rotate', axis=[1, 0, 0], input='flap_select', unit='0 UP, 1 10°, 2 30° (web flapPos)', rest_deg=0.0,
                     deg_per_unit=-17.0, min=0, max=2, note='pulling the handle up (rotating the aft end upwards) sets more flap')])
    ctx.moving.append(o)
    Mp = RN.frame((-TUN_W / 2 - 0.0005, 0.90, z1 - 0.06), (0, -1, 0), (0, 0, 1), (-1, 0, 0))
    B.placard(ctx, 'flapjb', Mp, 0, 0, d=0.0004, scale=0.85)


def cargo(ctx):
    """the rear cabin as a cargo bay: a ribbed aluminium floor with tie-down rings and a strap"""
    y0, y1 = -0.55 if False else 0.62 - 1.30, 0.60
    y0 = max(-0.75, ctx.zb * -1 + 0.2)
    V, F = C.rbox((0.98, y1 - y0, 0.012), 0.004, 2)
    ctx.add('CG_floor', V + (0, (y0 + y1) / 2, B.FLOOR + 0.006), F, 'metal')
    for k in range(9):
        V, F = C.rbox((0.94, 0.012, 0.006), 0.0025, 2)
        ctx.add(f'CG_rib{k}', V + (0, y0 + 0.08 + k * (y1 - y0 - 0.16) / 8, B.FLOOR + 0.0135), F, 'metal')
    rings = []
    for x in (-0.38, 0.38):
        for Y in (y0 + 0.12, (y0 + y1) / 2, y1 - 0.12):
            V, F = C.rbox((0.04, 0.03, 0.008), 0.003, 1)
            ctx.add(f'CG_cup{x:+.2f}{Y:.2f}', V + (x, Y, B.FLOOR + 0.016), F, 'steel')
            ring = [(x + 0.022 * math.cos(a), Y, B.FLOOR + 0.024 + 0.022 * math.sin(a) * 0.9) for a in np.linspace(0, 2 * math.pi, 25)]
            V, F = C.tube(ring, 0.0035, seg=8, caps=False)
            ctx.add(f'CG_ring{x:+.2f}{Y:.2f}', V, F, 'chrome')
            rings.append((x, Y))
    # a ratchet strap across the bay, lying slack on the floor
    xs = np.linspace(-0.38, 0.38, 24)
    Ym = (y0 + y1) / 2
    path = [(x, Ym + 0.03 * math.sin(x * 9), B.FLOOR + 0.016 + 0.002 * math.cos(x * 23)) for x in xs]
    V, F = B._strap(path, 0.035, 0.0018)
    ctx.add('CG_strap', V, F, 'belt', sharp=None)
    V, F = C.rbox((0.06, 0.04, 0.018), 0.004, 2)
    ctx.add('CG_ratchet', V + (0.12, Ym + 0.035 * math.sin(0.12 * 9), B.FLOOR + 0.026), F, 'steel')


def panel_placards(ctx):
    RN.panel_placards(ctx, extra=[('tape1', -0.33, -0.205), ('tape2', 0.40, 0.205)])


def build():
    ctx = B.Ctx(AC)
    B.shell(ctx)
    B.door_panels(ctx, 'metal')
    B.overhead(ctx)
    B.panel(ctx)
    B.glareshield(ctx)
    B.all_gauges(ctx)
    B.radios(ctx)
    B.switches(ctx)
    B.ignition(ctx)
    B.compass(ctx)
    panel_placards(ctx)
    plungers(ctx)
    tunnel(ctx)
    B.sticks(ctx)
    B.pedals(ctx)
    B.seat(ctx, 'ST_pilot', -0.29, 1.20, 'front', 'canvas', 'harness')
    B.seat(ctx, 'ST_copilot', 0.29, 1.20, 'front', 'canvas', 'harness')
    cargo(ctx)
    B.glass_from_exterior(ctx)
    return ctx

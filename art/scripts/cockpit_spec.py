# Sky Runner VR cockpits: the one source of truth for the panels, gauges and graphics atlas.
# Pure Python (no bpy, no PIL): imported by cockpit_dials.py (system Python, draws the graphics atlas) and by the
# Blender scripts (cockpit_build.py places the instruments; cockpit_export.py writes the sidecar JSON).
#
# Frames. Blender scripts work in Blender's frame: X right, Y forward (towards the nose), Z up, metres. The game frame
# (glTF, src/plane/model.js) is X right, Y up, nose to -Z: game = (x, z, -y).
# Panel coordinates (u, v) are metres on the tilted panel face: u to the right, v up the face, origin PANEL_O.
#
# Gauge angles here are clockwise degrees from 12 o'clock as the pilot sees the dial ("cw"). The sidecar converts
# them to right-handed rotations about the instrument's local +Z (towards the pilot): angle = -cw.
import math

VERSION = 1

# ---------------------------------------------------------------- the panel plane (all three aircraft)
PANEL_TILT = 0.12                       # rad; the top leans forward (src/plane/model.js face.rotation.x = -0.12)
PANEL_O = (0.0, 1.913, 0.15)            # Blender coords of the panel origin (u = v = 0); 5 cm under the web game's, to see over
PANEL_V = (-0.255, 0.245)               # v range of the panel face (bottom, top)
EYE = {'pilot': (-0.28, 1.14, 0.63), 'copilot': (0.28, 1.14, 0.63)}   # Blender; game (∓0.28, 0.63, -1.14): 82 cm over the
# seat, as a 180 cm man's (docs/CABIN.md of skyrunnerVR has the sources)

# ---------------------------------------------------------------- gauges
# kind -> dict(size mm of the dial face, parts: animated sub-objects {suffix: channel})
# channel: input name, unit, cw0 (cw degrees at input 0, or 'table'), k (cw degrees per unit), lo/hi clamp, axis
GAUGES = {
    'ASI': dict(size=80, title='AIRSPEED', parts={
        'needle': dict(input='airspeed_kt', unit='kt', cw0=-149.0, k=298.0 / 160.0, lo=0, hi=160)}),
    'AI': dict(size=80, title='ATTITUDE', parts={
        'roll': dict(input='bank_deg', unit='deg (right bank +)', cw0=0.0, k=-1.0, lo=-180, hi=180),
        'ball': dict(input='pitch_deg', unit='deg (nose up +)', axis='x', rest=0.0, per=1.0, lo=-30, hi=30)}),
    'ALT': dict(size=80, title='ALTITUDE', parts={
        'needle100': dict(input='altitude_ft', unit='ft', cw0=0.0, k=0.36, lo=-1000, hi=30000, note='one turn per 1,000 ft'),
        'needle1000': dict(input='altitude_ft', unit='ft', cw0=0.0, k=0.036, lo=-1000, hi=30000, note='one turn per 10,000 ft'),
        'needle10000': dict(input='altitude_ft', unit='ft', cw0=0.0, k=0.0036, lo=-1000, hi=30000, note='one turn per 100,000 ft')}),
    'TC': dict(size=80, title='TURN COORDINATOR', parts={
        'plane': dict(input='turn_rate_dps', unit='deg/s (right +)', cw0=0.0, k=20.0 / 3.0, lo=-6, hi=6,
                      note='standard rate (3 deg/s) puts the wing on the L/R mark, 20 deg'),
        'ball': dict(input='lateral_g', unit='g (ball right +)', cw0=0.0, k=-53.3, lo=-0.3, hi=0.3,
                     note='pivot at the centre of the tube arc, above the ball')}),
    'HI': dict(size=80, title='HEADING', parts={
        'card': dict(input='heading_deg', unit='deg', cw0=0.0, k=-1.0, lo=None, hi=None, note='continuous; the card turns anticlockwise as heading grows')}),
    'VSI': dict(size=80, title='VERTICAL SPEED', parts={
        'needle': dict(input='vertical_speed_fpm', unit='ft/min', cw0=-90.0, k=0.0773, lo=-2000, hi=2000)}),
    'TACH': dict(size=80, title='RPM', parts={
        'needle': dict(input='rpm', unit='rpm', cw0=-137.5, k=275.0 / 3000.0, lo=0, hi=3000,
                       note='the web panel shows 600 + 2100 * st.rpm while the engine has fuel')}),
    'OILT': dict(size=57, title='OIL °C', parts={
        'needle': dict(input='oil_temp_c', unit='°C', cw0=-100.0 - 200.0 * 30 / 120.0, k=200.0 / 120.0, lo=30, hi=150)}),
    'OILP': dict(size=57, title='OIL PSI', parts={
        'needle': dict(input='oil_press_psi', unit='psi', cw0=-100.0, k=2.0, lo=0, hi=100)}),
    'CHT': dict(size=57, title='CHT °C', parts={
        'needle': dict(input='cht_c', unit='°C', cw0=-100.0 - 200.0 * 50 / 230.0, k=200.0 / 230.0, lo=50, hi=280,
                       note='red line 245 °C (physics.js CHT.red)')}),
    'FUEL': dict(size=57, title='FUEL', parts={
        'needle': dict(input='fuel_fraction', unit='0..1 of the tank', cw0=-100.0, k=200.0, lo=0, hi=1)}),
    'AMM': dict(size=57, title='AMPS', parts={
        'needle': dict(input='amps', unit='A', cw0=0.0, k=1.5, lo=-60, hi=60)}),
    'FLAP': dict(size=57, title='FLAPS', parts={
        'needle': dict(input='flap_deg', unit='deg', cw0=-60.0, k=4.0, lo=0, hi=30, note='web: 0, 10, 30 deg for flapPos 0, 1, 2')}),
    'TRIM': dict(size=57, title='TRIM', parts={
        'needle': dict(input='trim', unit='physics st.trim', cw0=-60.0 + 120.0 * 0.5 / 0.8, k=120.0 / 0.8, lo=-0.5, hi=0.3,
                       note='DN at -0.5, T/O at 0, UP at +0.3, as the web panel')}),
    'CLOCK': dict(size=57, title='CLOCK', parts={
        'hour': dict(input='clock_hours', unit='h (0..12, fractional)', cw0=0.0, k=30.0, lo=None, hi=None),
        'minute': dict(input='clock_minutes', unit='min (fractional)', cw0=0.0, k=6.0, lo=None, hi=None),
        'second': dict(input='clock_seconds', unit='s', cw0=0.0, k=6.0, lo=None, hi=None)}),
}

# ASI colour arcs per aircraft (kt): white = flap range, green = normal, yellow = caution, red line = never exceed
ASI_ARCS = {
    'runner': dict(white=(40, 85), green=(48, 125), yellow=(125, 150), red=150),
    'bush': dict(white=(32, 75), green=(40, 110), yellow=(110, 138), red=138),
    'twin': dict(white=(55, 100), green=(62, 140), yellow=(140, 156), red=156, blue=88, redlow=60),
}


def cw(kind, part, value):
    ch = GAUGES[kind]['parts'][part]
    return ch['cw0'] + ch['k'] * value


# ---------------------------------------------------------------- panel layouts
# (id, gauge kind, u, v): gauge centres on the panel face. Node: INST_<id>.
SIXPACK = [('ASI', 'ASI', -0.39, 0.150), ('AI', 'AI', -0.29, 0.150), ('ALT', 'ALT', -0.19, 0.150),
           ('TC', 'TC', -0.39, 0.050), ('HI', 'HI', -0.29, 0.050), ('VSI', 'VSI', -0.19, 0.050)]

LAYOUT = {
    'runner': dict(
        gauges=SIXPACK + [
            ('CLOCK', 'CLOCK', -0.478, 0.040), ('AMM', 'AMM', -0.478, -0.040),
            ('TACH', 'TACH', 0.165, 0.150), ('FUEL_L', 'FUEL', 0.262, 0.160), ('FUEL_R', 'FUEL', 0.330, 0.160),
            ('FLAP', 'FLAP', 0.398, 0.160),
            ('OILT', 'OILT', 0.140, 0.048), ('OILP', 'OILP', 0.207, 0.048), ('CHT', 'CHT', 0.274, 0.048)],
        radios=[('AUDIO', 0.034), ('COMNAV1', 0.050), ('COMNAV2', 0.050), ('XPDR', 0.040)],
        stack_u=-0.02, stack_top=0.232,
        switches=['MASTER', 'ALT', 'AVIONICS', 'FUEL PUMP', 'BEACON', 'LAND', 'TAXI', 'NAV', 'STROBE'],
        switch_u=(-0.40, -0.125), switch_v=-0.125,
        breakers=['ALT FLD', 'INST', 'COM 1', 'COM 2', 'NAV', 'XPDR', 'FLAPS', 'FUEL P', 'LIGHTS', 'PITOT', 'BCN', 'STROBE'],
        breaker_u=(0.14, 0.47), breaker_v=(-0.070, -0.125),
        key=(-0.468, -0.140), flapswitch=(0.120, -0.181), quadrant=(-0.02, -0.170),
        trim_on='pedestal'),
    'bush': dict(
        gauges=SIXPACK + [
            ('CLOCK', 'CLOCK', -0.478, 0.040), ('AMM', 'AMM', -0.478, -0.040),
            ('TACH', 'TACH', 0.150, 0.150), ('FUEL_L', 'FUEL', 0.248, 0.160), ('FUEL_R', 'FUEL', 0.316, 0.160),
            ('OILT', 'OILT', 0.130, 0.048), ('OILP', 'OILP', 0.197, 0.048), ('CHT', 'CHT', 0.264, 0.048)],
        radios=[('COMNAV1', 0.050), ('XPDR', 0.040)],
        stack_u=-0.02, stack_top=0.205,
        switches=['MASTER', 'ALT', 'AVIONICS', 'FUEL PUMP', 'BEACON', 'LAND', 'NAV', 'STROBE'],
        switch_u=(-0.40, -0.14), switch_v=-0.125,
        breakers=['ALT FLD', 'INST', 'COM', 'XPDR', 'FUEL P', 'LIGHTS', 'PITOT', 'BCN'],
        breaker_u=(0.15, 0.44), breaker_v=(-0.080, -0.130),
        key=(-0.468, -0.140), plungers=(-0.085, 0.040, -0.175),
        trim_on='tunnel'),
    'twin': dict(
        gauges=SIXPACK + [
            ('CLOCK', 'CLOCK', -0.478, 0.040), ('AMM', 'AMM', -0.478, -0.040),
            ('TACH_L', 'TACH', 0.150, 0.150), ('TACH_R', 'TACH', 0.245, 0.150),
            ('FUEL_L', 'FUEL', 0.338, 0.162), ('FUEL_R', 'FUEL', 0.405, 0.162),
            ('OILT_L', 'OILT', 0.120, 0.048), ('OILT_R', 'OILT', 0.183, 0.048),
            ('OILP_L', 'OILP', 0.246, 0.048), ('OILP_R', 'OILP', 0.309, 0.048),
            ('CHT_L', 'CHT', 0.372, 0.048), ('CHT_R', 'CHT', 0.435, 0.048)],
        radios=[('AUDIO', 0.034), ('COMNAV1', 0.050), ('COMNAV2', 0.050), ('XPDR', 0.040)],
        stack_u=-0.02, stack_top=0.232,
        switches=['MASTER', 'ALT L', 'ALT R', 'AVIONICS', 'PUMP L', 'PUMP R', 'BEACON', 'LAND', 'NAV', 'STROBE'],
        switch_u=(-0.41, -0.12), switch_v=-0.125,
        breakers=['ALT L', 'ALT R', 'INST', 'COM 1', 'COM 2', 'NAV', 'XPDR', 'FLAPS', 'PUMP L', 'PUMP R', 'LIGHTS', 'PITOT'],
        breaker_u=(0.14, 0.47), breaker_v=(-0.070, -0.125),
        key=(-0.468, -0.140), quadrant=(-0.02, -0.170), trim_on='pedestal'),
}

# trim and flap indicators that sit off the panel (on the pedestal or tunnel) are placed by cockpit_build.py
OFFPANEL = {'runner': ['TRIM'], 'bush': ['TRIM'], 'twin': ['TRIM', 'FLAP']}

REG = {'runner': 'SR-101', 'bush': 'SR-214', 'twin': 'SR-330'}
NAME = {'runner': 'ISLAND RUNNER', 'bush': 'BUSH RUNNER', 'twin': 'TWIN RUNNER'}

# ---------------------------------------------------------------- the graphics atlas (instruments_<ac>.png)
ATLAS = 4096           # authoring size; exported at 2048
PX_MM = 8.0            # authoring density: 8 px/mm (4 px/mm in the 2K export)


def placards(ac):
    """(name, width mm, height mm, kind, text lines). Original text; no real makes, logos or replica panels."""
    reg = REG[ac]
    vne = ASI_ARCS[ac]['red']
    P = [
        ('reg', 46, 9, 'plate', [reg]),
        ('nosmoke', 34, 9, 'plate', ['NO SMOKING']),
        ('va', 70, 12, 'plate', [f'MANOEUVRING SPEED {int(vne * 0.68)} KT IAS', f'NEVER EXCEED {vne} KT IAS']),
        ('category', 96, 16, 'plate', ['THIS AEROPLANE MUST BE OPERATED IN THE NORMAL', 'CATEGORY IN DAY AND NIGHT VFR. NO AEROBATIC',
                                       'MANOEUVRES, INCLUDING SPINS, ARE APPROVED.']),
        ('compcard', 58, 22, 'devcard', ['FOR', 'N', '30', '60', 'E', '120', '150', 'STEER', '001', '031', '062', '091', '119', '148',
                                        'FOR', 'S', '210', '240', 'W', '300', '330', 'STEER', '179', '211', '242', '271', '298', '329']),
        ('fuel', 62, 11, 'plate', ['FUEL: AVGAS 100LL ONLY', 'USABLE {} L EACH TANK'.format(25 if ac == 'twin' else 15)]),
        ('swlabels', 0, 0, 'swlabels', LAYOUT[ac]['switches']),
        ('cblabels', 0, 0, 'cblabels', LAYOUT[ac]['breakers']),
        ('ignition', 30, 30, 'ignition', ['OFF', 'R', 'L', 'BOTH', 'START']),
        ('flapsw', 20, 34, 'flapsw', ['FLAPS', 'UP', '10°', '30°']),
        ('fuelsel', 64, 64, 'fuelsel', ['LEFT', 'BOTH', 'RIGHT', 'OFF'] if ac != 'twin' else ['ON', 'OFF', 'X-FEED']),
        ('trimlab', 40, 12, 'plate', ['NOSE DN  ◄  TRIM  ►  NOSE UP']),
        ('quadlab', 70, 10, 'plate', ['THROTTLE      PROP      MIXTURE'] if ac != 'twin' else ['THROTTLES     PROPS     MIXTURES']),
        ('elt', 30, 10, 'plate', ['ELT  ARM / ON']),
        ('mastercaution', 30, 8, 'plate', ['AVIONICS OFF FOR START']),
        ('serial', 40, 8, 'plate', [f'{NAME[ac]}  S/N {reg[3:]}-0{len(reg)}7']),
        ('pull', 26, 8, 'plate', ['PULL OPEN']),
        ('cabinheat', 26, 8, 'plate', ['CABIN HEAT']),
        ('cabinair', 26, 8, 'plate', ['CABIN AIR']),
    ]
    if ac == 'bush':
        P += [('tape1', 34, 9, 'tape', ['GPS / 12V']), ('tape2', 40, 9, 'tape', ['CHECK FUEL DRAINS!']),
              ('flapjb', 50, 12, 'plate', ['FLAPS  UP / 10 / 30', 'PULL UP  -  MAX 75 KT']),
              ('plungerlab', 80, 9, 'plate', ['THROTTLE     PROP     MIXTURE'])]
    if ac == 'twin':
        P += [('vmc', 60, 10, 'plate', ['VMC 60 KT  —  VYSE 88 KT']), ('engine', 40, 9, 'plate', ['L ENG    R ENG']),
              ('gearwarn', 40, 9, 'plate', ['FIXED GEAR — NO RETRACT'])]
    return P


RADIO_W = 159.0        # mm, a standard avionics slot
# raised parts on the radio faces, in mm from the face centre (x right, y up): knobs (x, y, r outer, r inner or 0)
# and button caps (x, y) of the sizes cockpit_build uses (flip-flops 10 x 5, xpdr 11 x 5 and 7 x 5, audio 10 x 8)
RADIO_PARTS = {
    'COMNAV': dict(knobs=[(-70, 0, 5.5, 0), (64, -2, 8.0, 5.0)], buttons=[(-32, -18.5), (22, -18.5)], bsize=(10, 5)),
    'XPDR': dict(knobs=[(64, 2, 6.5, 0)], buttons=[(33, 5), (46, 5), (33, -4), (46, -4)] + [(-69.5 + 9 * i, -14.5) for i in range(8)],
                 bsize=(11, 5)),
    'AUDIO': dict(knobs=[(71, -6, 4.0, 0)], buttons=[(-65.5 + 12.6 * i, 2) for i in range(10)], bsize=(10, 8)),
}


def switch_us(ac):
    L = LAYOUT[ac]
    n = len(L['switches'])
    u0, u1 = L['switch_u']
    return [u0 + (u1 - u0) * i / (n - 1) for i in range(n)]


def breaker_uvs(ac):
    """[(label, u, v)]: two rows, top row first"""
    L = LAYOUT[ac]
    names = L['breakers']
    per = (len(names) + 1) // 2
    u0, u1 = L['breaker_u']
    out = []
    for i, nm in enumerate(names):
        r, c = divmod(i, per)
        out.append((nm, u0 + (u1 - u0) * c / (per - 1), L['breaker_v'][r]))
    return out


def label_strip_mm(ac, kind):
    """(w, h) mm of the switch-label strip (centred on the switch row, above it) and the breaker plate"""
    L = LAYOUT[ac]
    if kind == 'swlabels':
        u0, u1 = L['switch_u']
        return (u1 - u0) * 1000 + 34, 10
    u0, u1 = L['breaker_u']
    va, vb = L['breaker_v']
    return (u1 - u0) * 1000 + 30, (va - vb) * 1000 + 30


def atlas_items(ac):
    """every rectangle in the graphics atlas, as (name, w_px, h_px)"""
    items = []
    kinds = []
    for gid, kind, u, v in LAYOUT[ac]['gauges']:
        if kind not in kinds:
            kinds.append(kind)
    for k in OFFPANEL[ac]:
        if k not in kinds:
            kinds.append(k)
    for k in kinds:
        d = GAUGES[k]['size']
        px = int(round((d + 4) * PX_MM / 8) * 8)
        items.append(('dial_' + k, px, px))
        if k == 'HI':
            items.append(('card_HI', px, px))
    items.append(('ball_AI', 1024, 512))
    items.append(('compass', 2048, 192))
    for rid, h in LAYOUT[ac]['radios']:
        items.append(('radio_' + rid, int(RADIO_W * PX_MM), int(h * 1000 * PX_MM)))
    for name, w, h, kind, lines in placards(ac):
        if kind in ('swlabels', 'cblabels'):
            w, h = label_strip_mm(ac, kind)
        items.append(('pl_' + name, int(w * PX_MM), int(h * PX_MM)))
    items.append(('swatch', 512, 128))      # flat colours for needles, pointers and knob tops
    return items


SWATCHES = ['white', 'black', 'orange', 'red', 'yellow', 'green', 'grey', 'steel', 'amber', 'blue', 'lcd', 'bezel']


def pack(items, size=ATLAS, pad=16):
    """deterministic shelf packing: tallest first. returns {name: (x, y, w, h)} in pixels, y down from the top"""
    order = sorted(items, key=lambda t: (-t[2], -t[1], t[0]))
    out = {}
    x = y = 0
    shelf = 0
    for name, w, h in order:
        if x + w + pad > size:
            x = 0
            y += shelf + pad
            shelf = 0
        if y + h > size:
            raise ValueError(f'atlas full at {name}')
        out[name] = (x, y, w, h)
        x += w + pad
        shelf = max(shelf, h)
    return out


def layout(ac):
    return pack(atlas_items(ac))


def uv_rect(ac, name):
    """atlas rect as UV (u0, v0, u1, v1), v up (Blender)"""
    x, y, w, h = layout(ac)[name]
    S = float(ATLAS)
    return (x / S, 1 - (y + h) / S, (x + w) / S, 1 - y / S)


def swatch_uv(ac, colour):
    """UV of the centre of a flat colour swatch"""
    u0, v0, u1, v1 = uv_rect(ac, 'swatch')
    i = SWATCHES.index(colour)
    n = len(SWATCHES)
    return (u0 + (u1 - u0) * (i + 0.5) / n, (v0 + v1) / 2)


if __name__ == '__main__':
    for ac in ('runner', 'bush', 'twin'):
        L = layout(ac)
        bottom = max(y + h for x, y, w, h in L.values())
        print(ac, len(L), 'items, used height', bottom)

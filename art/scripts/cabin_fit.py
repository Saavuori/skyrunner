# Sky Runner: the cabin made to fit a person (the Quest build). Pure Python and numpy, no bpy.
#
# The web game's fuselage (src/plane/model.js, sr_fus.py) has a cabin 1.19 m high whose roof slopes in at the shoulders:
# good from outside, too tight round a real 180 cm head on a headset. fit() is one smooth change of shape that gives the
# cabin head and shoulder room, and everything that touches the cabin goes through it: the cockpits' lining, windows and
# reveals (cockpit_build.py) and the exteriors of the Quest build (tools/convert-aircraft.py in skyrunnerVR). So inside
# and outside stay one shape. The web game's own models are not changed.
#
# Game axes: X right, Y up, nose to -Z, metres. What it does:
#   the roof goes up by UP over the cabin, evenly from the window sills to the roof, with the wing on it as it is (the
#   wing is moved, never bent; the struts are stretched to it); the raised part runs out into the windscreen ahead and
#   the tail behind;
#   the walls above the sills go out by up to WIDE, so the section is squarer where the head is;
#   the cowl's top goes down by DOWN, for the view over the nose.
# Below the sills nothing moves: the floor, the wheels, the gear and what the physics stands on are where they were.
import numpy as np

UP = 0.22                    # m
WIDE = 0.13                  # share of the half width
DOWN = 0.05                  # m
SILL, ROOF = 0.21, 0.685     # y: from where it stretches, and where it is all lifted
FRONT = (-2.25, -1.32)       # z: the windscreen's foot .. the wing's leading edge
BACK = (1.02, 2.95)          # z: the flaps' trailing edge .. the tail


def _ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def along(z):
    """how much of the change there is at z: all of it over the cabin"""
    return _ss(FRONT[0], FRONT[1], z) * (1 - _ss(BACK[0], BACK[1], z))


def fit(P, plane):
    """points (n, 3) of an aeroplane, moved"""
    P = np.array(P, dtype=np.float64, copy=True).reshape(-1, 3)
    x, y, z = P[:, 0].copy(), P[:, 1].copy(), P[:, 2].copy()
    ax = np.abs(x); w = along(z)
    cabin = np.clip((y - SILL) / (ROOF - SILL), 0, 1)
    # out on the wing: a strut is stretched evenly from its foot to the wing (a straight line stays straight); the
    # twin's engines hang from the wing and go with it whole
    if plane == 'twin':
        wing = np.clip((y + 0.30) / 0.30, 0, 1)   # (not the legs and wheels)
    else:
        wing = np.clip((y + 0.42) / (ROOF + 0.42), 0, 1)
    out = _ss(0.64, 0.80, ax)
    # (over the wing's span the lift does not fade ahead of or behind the cabin: the engines, the flaps)
    lift = UP * (cabin * w * (1 - out) + wing * _flat(z) * out)
    cowl = _ss(-2.0, -2.35, z) * (1 - 0.6 * _ss(-3.45, -3.75, z)) * np.clip((y + 0.05) / 0.35, 0, 1) * (ax < 0.8)
    P[:, 1] = y + lift - DOWN * cowl
    P[:, 0] = x * (1 + WIDE * w * _ss(0.10, 0.45, y) * (1 - _ss(0.64, 0.70, ax)))
    return P


def _flat(z):
    return ((z > -3.2) & (z < 2.4)).astype(float)


def fit_normals(P, N, plane, h=1e-4):
    """the normals (or tangents, with tangent=True below) at P after fit(): by the shape's own slope there"""
    J = _slope(P, plane, h)
    out = np.einsum('nij,nj->ni', np.linalg.inv(J).transpose(0, 2, 1), np.asarray(N, float))
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)


def fit_tangents(P, T, plane, h=1e-4):
    out = np.einsum('nij,nj->ni', _slope(P, plane, h), np.asarray(T, float))
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)


def _slope(P, plane, h):
    P = np.asarray(P, float).reshape(-1, 3); J = np.empty((len(P), 3, 3))
    for k in range(3):
        d = np.zeros(3); d[k] = h
        J[:, :, k] = (fit(P + d, plane) - fit(P - d, plane)) / (2 * h)
    return J

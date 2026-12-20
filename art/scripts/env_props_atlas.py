# Sky Runner props: the layout of the two shared atlases (plain data, no imports beyond os), used by the texture
# maker (env_props_tex.py, plain Python) and by the model builder (env_props_lib.py, Blender or plain Python).
#   props         2048^2 colour + alpha, 8 x 8 cells of 256 px: rows 0-5 opaque swatches (props.Opaque), rows 6-7
#                 alpha-cut cards (props.Cutout); 1024^2 normal and ORM beside it
#   props_decals  2048^2 colour + alpha (props.Decal, alpha-blended ground decals); rects in pixels below
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'art', 'export', 'quest', 'props')
TEXDIR = os.path.join(OUT, 'textures')
SIZE = 2048
GRID = 8
CELL = SIZE // GRID
INSET = 3.0 / SIZE          # UVs stay this far inside a cell (the swatches bleed to their own edge)

CELLS = [
    'planks_grey', 'planks_fresh', 'paint_white', 'paint_red', 'bark', 'endgrain', 'driftwood', 'crate_side',
    'rock', 'rock_moss', 'moss', 'soil', 'duff', 'sand', 'pebbles', 'leaf_litter',
    'metal_paint', 'metal_rust', 'corrugated', 'steel', 'tyre_tread', 'wheel_disc', 'drum_side', 'jerry_side',
    'canvas', 'burlap', 'rope', 'cone', 'buoy', 'hazard', 'glass', 'door',
    'fur', 'wool', 'feathers', 'wing', 'seal', 'shell', 'crab', 'bone',
    'cap_agaric', 'cap_plain', 'gills', 'nest', 'ash', 'signboard', 'plain_white', 'plain_dark',
    # alpha-cut cards
    'butterfly_a', 'butterfly_b', 'dragonfly_wing', 'leaf_card', 'seaweed', 'grass_blades', 'pine_twig', 'spoke_wheel',
    'net', 'wire_fence', 'feather', 'wrack', 'twig_card', 'straw', 'kelp', 'spare',
]
CUTOUT_FROM = 48
assert len(CELLS) == GRID * GRID


def cell_rect(name):
    """(u0, v0, u1, v1) of a cell in Blender's UV frame (v up), inset"""
    i = CELLS.index(name)
    cx, cy = i % GRID, i // GRID
    u0 = cx / GRID + INSET; u1 = (cx + 1) / GRID - INSET
    v1 = 1 - cy / GRID - INSET; v0 = 1 - (cy + 1) / GRID + INSET
    return (u0, v0, u1, v1)


def is_cutout(name):
    return CELLS.index(name) >= CUTOUT_FROM


# the decal atlas: name -> (x, y, w, h) in pixels from the top left, the decal's size on the ground in metres
# (length along the picture's x, width along its y), what it is and where it goes
DECALS = {
    'skid_a': ((0, 0, 1024, 256), (14.0, 3.5), 'twin tyre skid marks, touchdown', ['runway']),
    'skid_b': ((0, 256, 1024, 256), (10.0, 2.5), 'a single curving skid mark', ['runway', 'airfield_apron']),
    'oil_a': ((1024, 0, 512, 512), (1.6, 1.6), 'an oil stain with drips', ['airfield_apron']),
    'oil_b': ((1536, 0, 512, 512), (1.1, 1.1), 'a small dark oil spot ring', ['airfield_apron', 'settlement']),
    'crack_a': ((0, 512, 512, 512), (3.0, 3.0), 'branching tarmac cracks', ['runway', 'airfield_apron']),
    'crack_b': ((512, 512, 512, 512), (2.4, 2.4), 'alligator cracking', ['runway', 'airfield_apron']),
    'patch_a': ((1024, 512, 512, 512), (2.6, 2.6), 'a square darker tarmac patch with sealed edges', ['runway', 'airfield_apron']),
    'patch_b': ((1536, 512, 512, 512), (3.2, 3.2), 'a long tar-sealed crack repair', ['runway', 'airfield_apron']),
    'puddle_a': ((0, 1024, 512, 512), (2.4, 2.4), 'a puddle mask (alpha: water; use it to drive smoothness)', ['airfield_apron', 'runway', 'settlement']),
    'puddle_b': ((512, 1024, 512, 512), (1.5, 1.5), 'two small puddles (mask)', ['airfield_apron', 'runway', 'settlement']),
    'grass_wear_a': ((1024, 1024, 512, 512), (3.0, 3.0), 'grass worn to bare earth, a round patch', ['meadow', 'airfield_apron', 'settlement']),
    'grass_wear_b': ((1536, 1024, 512, 512), (4.0, 4.0), 'grass worn in two wheel ruts', ['meadow', 'airfield_apron']),
    'footpath': ((0, 1536, 1024, 256), (4.0, 1.0), 'a trodden earth footpath, repeats along its length', ['meadow', 'forest_floor', 'settlement']),
    'tyre_track': ((0, 1792, 1024, 256), (4.0, 1.0), 'tyre tread tracks in soft ground, repeats along its length', ['meadow', 'beach', 'settlement']),
    'line_yellow': ((1024, 1536, 512, 64), (4.0, 0.5), 'a worn yellow taxi line (the line is 0.15 m), repeats along its length', ['airfield_apron']),
    'line_white_dash': ((1024, 1600, 512, 64), (4.0, 0.5), 'a worn white dashed line, repeats along its length', ['airfield_apron', 'runway']),
    'hold_short': ((1024, 1664, 512, 128), (4.0, 1.0), 'hold-short bars: two solid and two dashed yellow lines, repeats', ['airfield_apron']),
    'tiedown_spot': ((1536, 1536, 256, 256), (1.2, 1.2), 'a painted tie-down circle', ['airfield_apron']),
    'parking_t': ((1792, 1536, 256, 256), (2.0, 2.0), 'a painted parking T', ['airfield_apron']),
    'chevron': ((1024, 1792, 256, 256), (1.5, 1.5), 'a painted arrow', ['airfield_apron']),
    'cross_spot': ((1280, 1792, 256, 256), (1.5, 1.5), 'a painted cross (closed/keep clear)', ['airfield_apron']),
    'footprints': ((1536, 1792, 256, 256), (1.0, 1.0), 'boot prints in sand or mud', ['beach', 'meadow']),
    'scorch': ((1792, 1792, 256, 256), (1.4, 1.4), 'a scorched ring of an old fire', ['meadow', 'beach', 'forest_floor', 'settlement']),
}


def decal_rect(name):
    (x, y, w, h) = DECALS[name][0]
    return (x / SIZE, 1 - (y + h) / SIZE, (x + w) / SIZE, 1 - y / SIZE)

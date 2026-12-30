// ---------- content: the Sleeping Isles, the authored islands ----------
// Plain data, no logic. docs/EPIC_ISLANDS.md is the design; world/epic.js turns this into heights, water and solid
// rock, world/epicland.js draws it, src/finds.js finds its secrets. Bump VERSION when a number moves the ground, the
// water, a strip or a secret (tests/fixtures/determinism.json holds heights of each island).
//
// Coordinates. Every point of an island is in metres from its middle (`at`, in the home frame): x east, z south, y up
// from the sea. Bearings are degrees, 0 north, 90 east. A `ring` is a list of [bearing, value, ...] round a middle,
// smoothly joined up; a `path` a list of points, straight between them.
//
// An island:
//   at, R, top   its middle in the home frame, a radius (m) that holds all its land, and about how high it is
//   seed         of its own noise
//   whole        true: no sudden steps where its building blocks, rivers and lakes meet (the other islands still have some: mending
//                them moves their ground)
//   relief       the ground, built up in order (world/epic.js OPS says what each does):
//     coast      ring [bearing, shore radius, cliff height]: the shelf under the sea, the beach, the coastal lowland
//     crown      ring [bearing, radius, height] round (x, z): a caldera's rim, down to the shore outside and to
//                `floor` inside, `inner` m wide
//     horn       a sharp peak h m high, standing r m out from its middle, with `ribs` ridges; it meets the ground it stands
//                on at `foot` of its height (0.3 unless given)
//     flutes     gullies running down from (x, z), about n round the circle, `amp` m deep
//     rough      crests and hollows `scale` m apart, `amp` m high, more of them the higher the ground
//     rolls      low hills `scale` m apart and about `amp` m high, inside a crown
//     bands      level beds of hard rock, a cliff every `step` m of height, `k` of the way to true steps
//     hollow     a hanging valley or bowl: the ground cut down to `floor` within r m of (x, z), walls rising `wall`
//                m a metre beyond
//     stack      a rock pillar h m high and r m across
//     fin        path [x, z, height, half width]: a wall of rock, sheer on both sides, on land or in the sea
//     pillars    a field of such pillars, one at most every `cell` m within r of (x, z), sizes between the pairs given
//     table      ring [bearing, radius, height]: a plateau with a sheer edge, `wall` m a metre, over a scree slope
//     ridge      path [x, z, height, half width]: a crest along it
//     cut        path [x, z, floor, half width]: a canyon or a sea channel, walls rising `wall` m a metre
//     atoll      ring [bearing, the reef's outer edge, how high its banks stand]: reef and sandbanks round a lagoon `deep` m deep, bank [how far in
//                from the edge, half width], hole [x, z, radius]: a deep round one, lane [x, z, bearing, length, half width]: no coral in it
//     isles      steep green isles in shallow water, at: [x, z, radius, height] each
//     trough     path [x, z, floor, half width]: a valley or fjord the ice has cut, round at the foot: `wall`, `foot`, `out` (metres), `shelf`
//     glacier    path [x, z, height, half width]: ice down to a straight wall at z = `front`, `bulge` m higher in its middle, crevasses `deep` m
//     plate      the ground brought to `h` within r m, eased out over `ease` m
//     horn with crag   the same, weathered: arms [bearing, how far that side reaches], gully and fine: how deep the great and the small
//                gullies are, ledge [how far apart in height, how much where bare, how much where soft], cap: the height its slopes
//                make for, and over that tops [x, z from its middle, height, radius]
//     dome       a rounded hill h m high with humps [x, z from its middle, height, radius] under a crown of rock [height, radius]
//     crest      path [x, z, height, half width]: a sharp crest with saddles, spurs and ravines
//     tilt       a tilted block: from (x, z) a long back down towards the bearing `back`, slope [how far down it, height], and a
//                broken face on the other side
//     crack      gullies `size` m apart and `gully` m deep, and ledges, in a face too smooth, within r of (x, z), over `above` m
//     edge       a broken edge: beyond the line through (x, z), towards the bearing `out`, the rock lies `drop` m lower, in blocks
//     bench      path [x, z, height, half width]: a ledge, eased out over `ease` m (even: smooth enough to land on). The base
//                noise comes on top of these heights
//   rivers       path [x, z, water level, half width]: the bed `depth` deep, the banks rising `wall` m a metre
//                (white: how readily it breaks to foam as it steepens, 11 unless given; the headset game's)
//   falls        a sheet of water from `lip` [x, y, z] to the pool at `foot`, `width` m wide
//   lakes        a water level inside a ring [bearing, radius] round (x, z), `depth` m deep in the middle
//   places       the strips: `main` is the island's own (its place on the map and the one deliveries go to); others
//                are places of their own. oneWay: 1 or -1: only ever landed on along (1) or against (-1) its heading,
//                because of the ground at the far end, and taken off from the other way
//   solids       rock that no height field can hold (arches, roofs, overhangs): each becomes chains of balls (world/epic.js
//                partsOf: chain, vault, ledge, islet; melt: how far (m) the chains run into each other), and the mesh and the collision are both made from those
//   cave         a cave under the ground, open to the sky and the sea (world/cave.js says what its fields are); `under`: what is on its
//                floor, in an island's own words (relief beginning with cavefloor, rivers, lakes, falls, places, woods, props, life ...)
//   woods        what grows: slope [full, none]: the ground's normal (its up part) at which the forest is whole and gone;
//                line [full, none]: the same by height (m); glades [x, z, r]: open ground; giants: the share of trees that
//                stand out over the canopy; palms: how far inland (m) the shore's palms go; groves [x, z, r, giants];
//                plains [x, z, r]: open grassland where thickets and lone trees stand, clear of the haunts and the trails
//   finds        the hidden things: see src/finds.js; props: what stands about; glow: plants that shine at night (trees: true: up in the crowns; water: true: what swims in a lake)
//   mists, bare  mist cards; ground trodden bare
//   life         the animals: see world/wildlife.js
//   rocks, feet  standing rocks that are models (Hacklestone's blades): [kind, x, z, y, turn, size, tilt] and a kind's half length and
//                half depth; drawn and met by the headset game (BladesView), kept clear of plants here
//   tunnel       [half its width, how high over the floor it starts]: the air kept open along the middle of every `cut`, so that it can be
//                flown low: no tree's crown reaches into it (epic.js clearOfLanes); lower trees and bushes stay
// An island may have a file of its own in isles/ (all new ones do) and is named in the list below.
import emberhorn from "./isles/emberhorn.js";
import lanternwell from "./isles/lanternwell.js";
import stillwater from "./isles/stillwater.js";
import palesand from "./isles/palesand.js";
import skyglass from "./isles/skyglass.js";
import hacklestone from "./isles/hacklestone.js";
import winterhark from "./isles/winterhark.js";
import highshade from "./isles/highshade.js";

export const VERSION = 7;

// Which islands are built (world/epicland.js): near, m from its shore: how near the aircraft must be before an island is built
// at all, and drop: how far off it is let go. Within `always` m it is built whatever can be seen; further off only if the haze
// of a clear day (haze: its density) would let `least` of it through, a mountain further than a plain of sand. Above that,
// up to `ahead` are held, made ready at quiet moments, the nearest first and `lean` m ahead of the nose for those in front
export const BUILD = { near: 34000, drop: 42000, always: 16000, haze: 0.000085, least: 0.04, ahead: 10, lean: 6000 };

// What the ground is made of (world/land.js), for every island; an island's own `land` changes some of it:
//   hill        how far apart hills of another nature are (m): craggy or smooth, wooded or open
//   turf        how steep (rise over run) turf still lies on a middling hill; craggy: how much less on the craggiest, and as much
//               more on the smoothest; crest, hollow: how much less on a crest and more in a hollow; beds: the same in a hard and a
//               soft bed; gully: in the gullies and on the ribs between; patch: from place to place; sheer: steeper than this it is
//               always rock; soft: over how much steepness turf gives way to it
//   bed, chute  how thick a bed of rock is, how wide a gully (m); knolls: how much rock breaks through turf, less the higher
//   face, reach how steep a face drops stones, and how far down (nodes of the land map, some 12 m each) they lie
//   open        how much of the steeper ground is open grass and not forest (0 none, 1 all)
//   green       deeper soil: [x, z, r, how much steeper turf holds in its middle]
//   sun         the way to the early afternoon's sun: x east, z south (noon is due north here)
export const LAND = { hill: 1150, turf: 1.3, craggy: 0.7, crest: 0.35, hollow: 0.4, beds: 0.22, gully: 0.65, patch: 0.2, sheer: 1.5, soft: 0.9, bed: 64, chute: 92, knolls: 0.16, face: 1.15, scree: 2.1, reach: 9, open: 0.6, sun: [-0.45, -0.89] };

export const ISLES = [
    {
        key: "veilcrown", name: "Veilcrown", n: 900, type: "volcanic",
        // (the colour of its shallows)
        water: [0.12, 0.5, 0.4],
        blurb: "a drowned crater ringed by thousand-metre walls, a jungle lake inside and one way in",
        at: [17500, -5500], R: 5200, top: 1590, seed: 4107,
        relief: [
            { op: "coast", cap: 26, ring: [[0, 3750, 190], [14, 4300, 260], [26, 4420, 240], [38, 4060, 400], [48, 3980, 300], [60, 4350, 60], [74, 4780, 90], [88, 4650, 170], [104, 3950, 120], [118, 4500, 40], [130, 4820, 130], [141, 4250, 60], [154, 3700, 20], [166, 4150, 60], [180, 4420, 110], [193, 3650, 10], [206, 3880, 30], [220, 4650, 90], [232, 4500, 30], [246, 3950, 0], [262, 3860, 0], [276, 4120, 40], [288, 4700, 130], [299, 4900, 150], [311, 4250, 60], [324, 3850, 30], [340, 4350, 220]] },
            { op: "crown", x: 500, z: -200, floor: 306, inner: 720,
                ring: [[0, 2150, 900], [22, 2250, 1130], [42, 2200, 860], [66, 2150, 1040], [92, 2200, 900], [115, 2300, 1030], [138, 2200, 720], [160, 2150, 640], [182, 2200, 830], [205, 2250, 960], [224, 2250, 860], [238, 2200, 700], [253, 2200, 520], [268, 2200, 760], [282, 2250, 880], [303, 2200, 960], [326, 2250, 760], [345, 2200, 660]] },
            { op: "flutes", x: 500, z: -200, n: 38, amp: 250, fine: 80 },
            { op: "rough", scale: 520, amp: 95 },
            // the Fang, at the back of the crown, and its lesser teeth
            { op: "horn", x: 2620, z: -900, h: 1430, r: 980, ribs: 3, turn: 20, pow: 1.5 },
            { op: "horn", x: 1420, z: -2230, h: 1190, r: 720, ribs: 4, turn: 65, pow: 1.4 },
            { op: "horn", x: -1230, z: -1440, h: 1010, r: 640, ribs: 3, turn: 80, pow: 1.35 },
            { op: "horn", x: -1560, z: -260, h: 905, r: 430, ribs: 3, turn: 10, pow: 1.25 },
            { op: "horn", x: -1180, z: 1130, h: 850, r: 430, ribs: 4, turn: 30, pow: 1.25 },
            { op: "horn", x: 2560, z: 760, h: 1040, r: 640, ribs: 3, turn: 100, pow: 1.4 },
            // knolls and teeth of rock standing in the crater's jungle
            { op: "horn", x: 640, z: 1190, h: 520, r: 330, ribs: 3, turn: 40, pow: 1.1 },
            { op: "horn", x: 1010, z: -1180, h: 560, r: 340, ribs: 4, turn: 10, pow: 1.15 },
            { op: "horn", x: -620, z: -990, h: 470, r: 260, ribs: 3, turn: 70, pow: 1.05 },
            { op: "horn", x: 1620, z: 420, h: 480, r: 270, ribs: 3, turn: 25, pow: 1.1 },
            { op: "bands", step: 84, k: 0.3, above: 80 },
            { op: "rough", scale: 130, amp: 16 },
            // Blindwater's hanging valley, open to the sea only high on the north-east side
            { op: "plate", x: 2350, z: -2780, r: 300, h: 462.5, ease: 190 }, { op: "hollow", x: 2350, z: -2780, r: 330, floor: 462, wall: 1.1 },
            { op: "hollow", x: 2490, z: -2945, r: 80, floor: 456, wall: 1.5 },
            // the cleft in the sea cliff that the Thread falls down
            { op: "hollow", x: 2631, z: -3113, r: 95, floor: -9, wall: 7 },
            // the Amphitheatre under the Veil
            { op: "hollow", x: -2010, z: 575, r: 285, floor: 61.8, wall: 7 },
            // the Whale: a long fin of rock out from the south-eastern head, with a passage right through it (the Throat; its
            // roof is a solid)
            { op: "fin", path: [[3480, 2900, 128, 120], [3900, 3330, 122, 92], [4180, 3600, 74, 62]] },
            { op: "cut", path: [[4060, 3170, -9, 30], [3740, 3490, -9, 30]], wall: 9 },
            // the pillar the Eyelet's arch comes down on
            { op: "stack", x: -4440, z: -2362, r: 34, h: 40 },
            // the shelf the hot springs run down
            { op: "plate", x: 900, z: 2560, r: 150, h: 176, ease: 130 },
            // the Widow's Ledge
            { op: "plate", x: 3560, z: 260, r: 60, h: 470, ease: 160 },
            { op: "stack", x: -3420, z: -3180, r: 62, h: 118 }, { op: "stack", x: -3560, z: -3010, r: 34, h: 74 }, { op: "stack", x: -900, z: -4480, r: 48, h: 96 },
            { op: "stack", x: -3700, z: 2860, r: 95, h: 46 },
        ],
        rivers: [
            { id: "cleft", name: "the Cleft", depth: 3, wall: 2.6, bank: 26, path: [[-560, 130, 290, 46], [-900, 230, 289.6, 40], [-1220, 340, 289, 34], [-1480, 398, 288, 30], [-1716, 478, 286, 26]] },
            { id: "run", name: "Veil Run", depth: 2.2, wall: 1.9, bank: 60, path: [[-1885, 545, 61, 20], [-1990, 598, 60.6, 24], [-2110, 680, 59, 26], [-2290, 800, 50, 21], [-2520, 840, 40, 22], [-2760, 720, 30, 23], [-2990, 690, 19, 24], [-3230, 850, 10, 26], [-3480, 930, 4, 30], [-3760, 960, 1.2, 38], [-4060, 1010, 0.2, 60]] },
            { id: "blind", name: "Blindwater's spill", depth: 1.6, wall: 1.2, bank: 14, path: [[2440, -2890, 459.8, 10], [2490, -2950, 459, 8], [2528, -2990, 457.8, 7]] },
        ],
        falls: [
            { id: "veil", name: "the Veil", lip: [-1772, 284, 497], foot: [-1815, 61, 512], width: 92 },
            { id: "thread", name: "the Thread", lip: [2530, 457.6, -2993], foot: [2574, 0, -3045], width: 14 },
        ],
        lakes: [
            { id: "mere", name: "the Mere", x: 190, z: -80, level: 290, depth: 46, ring: [[0, 760], [25, 1020], [48, 930], [72, 780], [95, 760], [118, 900], [142, 860], [165, 640], [186, 700], [204, 960], [222, 1010], [243, 880], [262, 800], [284, 690], [306, 760], [326, 720], [344, 660]] },
            { id: "theatre", name: "the Veil's pool", x: -1852, z: 526, level: 61, depth: 8, ring: [[0, 74], [40, 60], [75, 78], [110, 92], [150, 70], [190, 84], [235, 96], [280, 82], [320, 92]] },
            { id: "blindwater", name: "Blindwater", x: 2350, z: -2780, level: 460, depth: 18, ring: [[0, 215], [45, 250], [90, 190], [140, 235], [200, 260], [250, 200], [300, 240]] },
            { id: "kettle1", name: "the Kettles", x: 862, z: 2470, level: 181, depth: 2.4, hot: true, ring: [[0, 21], [70, 27], [140, 20], [220, 26], [300, 22]] },
            { id: "kettle2", name: "the Kettles", x: 902, z: 2528, level: 177, depth: 2, hot: true, ring: [[0, 17], [80, 24], [160, 18], [240, 22], [310, 17]] },
            { id: "kettle3", name: "the Kettles", x: 960, z: 2580, level: 173, depth: 2, hot: true, ring: [[0, 25], [60, 19], [150, 26], [220, 18], [300, 24]] },
        ],
        isletsInLake: [{ x: 60, z: -330, r: 105, h: 306 }],
        places: [
            { key: "landfall", main: true, name: "Veilcrown", x: -3560, z: 330, hdg: 174, len: 560, surf: "grass", slope: 0, elev: 7 },
            { key: "mere", name: "Mere Strip", x: 1475, z: -498, hdg: 73, len: 430, surf: "grass", slope: 0.022, elev: 309, oneWay: 1, R: 420 },
            { key: "ledge", name: "Widow's Ledge", x: 3560, z: 260, hdg: 128, len: 285, surf: "gravel", slope: -0.05, elev: 474, oneWay: -1, hidden: true, R: 260 },
        ],
        wind: { from: 250, spd: 3.2 },
        solids: [
            { id: "eyelet", cell: 3, chain: [[-4262, 40, -2266, 34], [-4290, 80, -2281, 25], [-4333, 104, -2304, 18], [-4377, 92, -2327, 18], [-4412, 56, -2346, 21], [-4430, -12, -2356, 32]] },
            { id: "throat", cell: 3.5, vault: { at: [3900, 3330], hdg: 225, long: 150, span: 58, rise: 52, thick: 26, top: 112 } },
            // the Keeper's Stones, on the islet in the Mere: a ring, its door to the Cleft
            { id: "stones", cell: 0.75, rough: 0.16, stones: { at: [60, -330, 306], r: 15, n: 11, h: [5.5, 10], w: 1.55, door: 249, gone: [4, 7] } },
            // the rock the Veil leaps from, standing out over the hollow, so there is room behind the water
            { id: "lip", cell: 3.5, rough: 0.8, ledge: { from: [-1650, 284, 457], to: [-1766, 280.5, 495], wide: 170, thick: 52 } },
        ],
        // cards of mist (render/inland.js): n of them within r of (x, z) at height y, give or take h; size: each's; wide:
        // how much wider than high; kind 1 lies there from before dawn till the sun is up, 2 is steam, 3 cloud on the tops
        mists: [
            { x: 200, z: -60, y: 300, r: 900, h: 16, n: 70, size: 150, wide: 2.8, strength: 0.4, kind: 1 },
            { x: 900, z: 900, y: 330, r: 700, h: 40, n: 34, size: 170, wide: 2.4, strength: 0.34, kind: 1 },
            { x: 700, z: -1300, y: 340, r: 600, h: 40, n: 30, size: 170, wide: 2.4, strength: 0.34, kind: 1 },
            { x: -2500, z: 760, y: 62, r: 420, h: 24, n: 30, size: 120, wide: 2.4, strength: 0.34, kind: 1 },
            { x: -3300, z: 800, y: 34, r: 600, h: 20, n: 26, size: 150, wide: 2.8, strength: 0.28, kind: 1 },
            { x: 2350, z: -2780, y: 470, r: 280, h: 14, n: 18, size: 110, wide: 2.4, strength: 0.4, kind: 1 },
            { x: 905, z: 2525, y: 186, r: 60, h: 5, n: 16, size: 26, wide: 1, strength: 0.4, kind: 2 },
            { x: 2700, z: -860, y: 1010, r: 760, h: 90, n: 40, size: 300, wide: 2.8, strength: 0.2, kind: 3 },
            { x: -1300, z: -1500, y: 820, r: 900, h: 80, n: 36, size: 280, wide: 2.8, strength: 0.17, kind: 3 },
            { x: 1400, z: -2350, y: 900, r: 800, h: 80, n: 30, size: 280, wide: 2.8, strength: 0.17, kind: 3 },
        ],
        woods: { slope: [0.8, 0.6], line: [860, 1180], giants: 0.085, palms: 130, glades: [[-3628, 440, 60], [-3640, -320, 85], [-3645, -640, 85], [1475, -498, 150], [760, 700, 46], [100, -1250, 150], [905, 2525, 98], [-3500, 1100, 170], [-1900, 2505, 16], [60, -330, 118],
            // long openings beside the usual ways, where one flying low meets the herds (src/life/encounters.js)
            [-3677, 743, 119], [-3580, 718, 117], [-3481, 702, 105], [-3381, 693, 96], [-3280, 685, 100], [-3038, 863, 120], [-2591, 828, 106], [-2395, 784, 100], [-2218, 541, 120], [-2101, 498, 115], [-2012, 452, 120], [-1919, 415, 112], [-1823, 386, 100], [-1462, 548, 117], [-1097, 382, 113], [-1167, 180, 113], [-1001, 353, 120], [-1074, 143, 120], [-852, 35, 119], [-761, -5, 117], [-665, -36, 105], [532, 618, 99], [871, 615, 114], [1199, -11, 117], [1273, -79, 119], [1340, -153, 109], [1401, -233, 98], [1460, -315, 98], [1299, -496, 119], [1232, -571, 117], [1173, -651, 105], [1119, -737, 96], [1065, -822, 101], [1006, -902, 114], [1171, -1038, 114], [813, -1343, 119], [713, -1355, 118], [613, -1357, 106], [512, -1351, 97], [412, -1344, 100], [312, -1344, 112], [212, -1354, 120], [198, -1133, 120], [118, -1065, 120], [52, -989, 115], [-21, -921, 103], [-99, -857, 96], [-176, -792, 103], [-247, -721, 115], [-403, -868, 115], [-311, -644, 120], [-476, -799, 120], [-554, -734, 111], [-631, -669, 99], [-569, -267, 119], [304, 557, 112], [687, 785, 116], [703, 884, 103], [712, 985, 96], [767, 1280, 120], [546, 1329, 120], [801, 1374, 112], [556, 1429, 112], [565, 1529, 99], [861, 1566, 97], [-759, 303, 100], [-1835, 643, 100], [-2027, 757, 100], [-3492, 818, 100], [2410, -3026, 100], [1841, 1775, 107], [2678, -1638, 120], [2673, -1739, 110], [2424, -1692, 110], [2666, -1839, 99], [2544, -2325, 106], [2524, -2525, 100], [1623, -3855, 107], [1538, -3909, 118], [1453, -3963, 118], [-977, -3915, 102], [-1071, -3879, 96], [-1167, -3852, 103], [-1366, -3818, 120], [-1464, -3798, 111], [-3422, -3197, 96], [-3706, 540, 110], [-3377, 834, 107], [-3284, 794, 97], [-3191, 756, 99], [-3101, 712, 111], [-2245, 699, 117], [-1944, 672, 97], [-1685, 270, 120], [-1613, 201, 111], [-1073, 41, 118], [-991, -18, 107], [-912, -80, 97], [-1036, -353, 99], [-839, -148, 99], [-958, -416, 111], [-772, -223, 111], [1234, 82, 111], [1300, 157, 99], [1364, 235, 97], [1430, 311, 107], [1503, 380, 118], [1355, 537, 118], [1422, 612, 118], [1486, 691, 107], [1744, 561, 97], [1552, 767, 97], [1818, 628, 99], [1623, 836, 99], [1885, 703, 111], [1702, 898, 111], [2142, 269, 119], [2223, 85, 106]], groves: [[330, 1010, 330, 0.2], [100, -1250, 330, 0.24], [-2900, 1200, 420, 0.12], [900, -900, 260, 0.12]] },
        // the hidden things, in the order their hints come. at: [x, z] (and y, or the ground's); how each is found:
        //   gate  flown through: { hdg: the way through, w: half its width, y: [lowest, highest] } at `at`
        //   near  within r m, no more than agl m over the ground there (night: only after dark)
        //   land  by landing at the place of that key
        // hint: what the atlas says before; text: after; coins: once
        finds: [
            { id: "thread", name: "The Thread", at: [2560, -3030], how: "near", r: 620, below: 560, coins: 50, hint: "Pilots passing north-east of the crown swear a white line hangs down the sea cliff.", text: "A lake must feed it. The water never seems to reach the sea." },
            { id: "blindwater", name: "Blindwater", at: [2350, -2780], how: "near", r: 420, agl: 260, coins: 60, hint: "The white line on the north-east cliff has to start somewhere.", text: "A lake on a shelf four hundred and sixty metres up, hidden by its own ridge." },
            { id: "rookery", name: "The Rookery", at: [-160, -3830], how: "near", r: 520, below: 330, coins: 50, hint: "Gulls go home to the north coast every evening, thousands of them.", text: "Every ledge for half a mile is a nest. They all go up at once." },
            { id: "eyelet", name: "The Eyelet", at: [-4345, -2308], how: "gate", hdg: 28, w: 44, y: [2, 92], coins: 80, hint: "Off the north-west head the rock has a hole in it. You can see the sky through.", text: "Clean through, with a wing's length to spare." },
            { id: "camp", name: "Camp Nine", at: [760, 700], how: "near", r: 260, agl: 130, coins: 70, hint: "Someone was here before: there is canvas on the south-east shore of the crater lake.", text: "Tents, instruments, a table laid for six. The last page of the log says: 'The lights came back in the north trees. All of us are going.'" },
            { id: "lanterns", name: "The Lantern Grove", at: [100, -1250], how: "near", r: 300, agl: 220, night: true, coins: 90, hint: "Camp Nine's log speaks of lights in the trees north of the lake. Only after dark.", text: "They brighten as you pass over, one after another, as if to see you off." },
            { id: "stones", name: "The Keeper's Stones", at: [60, -330], how: "near", r: 260, agl: 150, coins: 60, hint: "The islet in the Mere is too round, and too bare.", text: "Older than the camp by a thousand years. The doorway looks straight at the Cleft, where the sun goes down at midsummer." },
            { id: "veil", name: "Behind the Veil", at: [-1772, 497], how: "gate", hdg: 197, w: 38, y: [64, 236], coins: 150, hint: "The great fall leaps from an overhang. There is a gap between the water and the rock.", text: "Dark, deafening, and wet through the vents. Then daylight." },
            { id: "kettles", name: "The Kettles", at: [905, 2525], how: "near", r: 300, agl: 170, coins: 50, hint: "On cold mornings there is steam over the southern forest.", text: "Three pools, each hotter than the last, blue as a gas flame." },
            { id: "wreck", name: "The Aircraft in the Trees", at: [-1900, 2505], how: "near", r: 240, agl: 150, coins: 70, hint: "The south-west ridge took someone's aircraft. The forest never let it down.", text: "Both wings still on, thirty metres up. The seats are empty and the doors are open." },
            { id: "throat", name: "The Whale's Throat", at: [3900, 3330], how: "gate", hdg: 225, w: 30, y: [1, 60], coins: 120, hint: "A long rock like a whale lies off the south-east head. It swallows the tide and gives it back.", text: "In at its side and out at the other, a hundred and fifty metres of dark." },
            { id: "ledge", name: "Widow's Ledge", at: [3560, 260], how: "land", place: "ledge", coins: 200, hint: "Camp Nine had its stores flown in. Not to the lake: to 'the ledge, on the sunrise side, where nobody looks'.", text: "Two hundred and eighty-five metres of gravel with nothing at the end. Someone kept it swept." },
        ],
        complete: { coins: 600, text: "All twelve. The last page of Camp Nine's log has a bearing on it, south-east, and one word: 'Singing.'" },
        // what stands about (world/epicfinds.js): [model, x, z, heading, more]; y is up from the ground; pack: a model of
        // the pack (assets/epic/props.glb), else one of assets/env
        props: [
            { pack: "tent", at: [751, 690], hdg: 40, s: 1.9 }, { pack: "tent", at: [768, 685], hdg: 300, s: 1.7 }, { pack: "tent", at: [777, 703], hdg: 250, s: 1.9 }, { pack: "campfire_ring", at: [762, 699], hdg: 0, s: 1.3 }, { pack: "picnic_table", at: [756, 708], hdg: 20, s: 1.15 },
            { pack: "crates_stack", at: [742, 702], hdg: 15, s: 1.3 }, { pack: "crate_wood", at: [745, 709], hdg: 70, s: 1.2 }, { pack: "oil_drum_rusty", at: [739, 706], hdg: 0 }, { pack: "oil_drum_rusty", at: [740.4, 707.6], hdg: 80 }, { pack: "jerry_can", at: [764, 710], hdg: 30 }, { pack: "firewood_stack", at: [772, 712], hdg: 100 }, { pack: "signpost", at: [735, 684], hdg: 300, s: 1.2 }, { pack: "rowboat", at: [716, 636], hdg: 330 }, { pack: "backpack", at: [759, 694], hdg: 10 },
            { model: "aircraft_wreck", at: [-1900, 2505], y: 17, hdg: 205, tilt: [14, 9], s: 1 },
            { model: "lighthouse", at: [-3700, 2860], y: -0.4, hdg: 250, s: 1.25 }, { model: "shipwreck", at: [-905, 3560], y: 0, sea: true, hdg: 215, s: 1 },
        ],
        // at first light, some mornings' mist has long necks in it (src/life/herds.js; what they are is another island's secret)
        haunts: {
            shallows: { at: [820, 420], r: 200, do: "drink" }, riverbank: { at: [-3557, 976], r: 20, do: "rest" }, blackrocks: { at: [-3735, 797], r: 20, do: "rest" }, dryslope: { at: [-3586, 760], r: 26, do: "rest" },
            // where the crown stags graze and the mere buffalo stand: beside Landfall's strip and under both its climb-outs, then round the lake
            // the two great pale stags: by the river mouth, under the way in from the sea, and in the shallows of the lake
            crown_mouth: { at: [-3712, 1022], r: 20, do: "graze", plain: true }, crown_mere: { at: [952, 10], r: 20, do: "wallow", plain: true },
            strip_end: { at: [-3535, 735], r: 55, do: "graze", plain: true }, shore_flat: { at: [-3665, 640], r: 45, do: "graze", plain: true },
            south_flat: { at: [-3520, 1140], r: 60, do: "graze", plain: true }, south_meadow: { at: [-3535, 1300], r: 70, do: "graze", plain: true },
            north_glade: { at: [-3640, -320], r: 70, do: "graze", plain: true }, north_far: { at: [-3645, -640], r: 60, do: "graze", plain: true },
            // more along the ordinary way round, so that a group is never far
            m0: { at: [39, -312], r: 25, do: "graze", plain: true },
            m1: { at: [315, 598], r: 25, do: "graze", plain: true },
            m2: { at: [819, 604], r: 25, do: "graze", plain: true },
            m3: { at: [1451, -579], r: 25, do: "graze", plain: true },
            m4: { at: [955, -751], r: 25, do: "graze", plain: true },
            m5: { at: [758, -1302], r: 25, do: "graze", plain: true },
            m6: { at: [191, -1243], r: 25, do: "graze", plain: true },
            m7: { at: [-365, -1123], r: 25, do: "graze", plain: true },
            m8: { at: [535, 1065], r: 25, do: "graze", plain: true },
            m9: { at: [955, 2483], r: 25, do: "graze", plain: true },
            m10: { at: [2242, -259], r: 25, do: "graze", plain: true },
            m11: { at: [2247, -2503], r: 25, do: "graze", plain: true },
            m12: { at: [2589, -2905], r: 25, do: "graze", plain: true },
            m13: { at: [1838, -3839], r: 25, do: "graze", plain: true },
            m14: { at: [-737, -3918], r: 25, do: "graze", plain: true },
            m15: { at: [-1193, -3692], r: 25, do: "graze", plain: true },
            m16: { at: [-3700, -2533], r: 25, do: "graze", plain: true },
            m17: { at: [-4378, -1863], r: 25, do: "graze", plain: true },
            m18: { at: [-4320, -1235], r: 25, do: "graze", plain: true },
            strip_side: { at: [-3628, 440], r: 40, do: "graze", plain: true },
            // on the floor of the gorge, the way in from the sea: beside Veil Run and the Cleft
            run_low: { at: [-2872, 676], r: 20, do: "drink", plain: true }, run_mid: { at: [-2640, 802], r: 20, do: "drink", plain: true }, run_high: { at: [-2205, 735], r: 20, do: "drink", plain: true },
            run_pool: { at: [-1956, 540], r: 22, do: "drink", plain: true }, run_bend: { at: [-2069, 610], r: 22, do: "drink", plain: true }, cleft_bank: { at: [-1062, 300], r: 20, do: "drink", plain: true },
            mouth_north: { at: [-3640, 915], r: 40, do: "drink", plain: true }, mouth_south: { at: [-3655, 1035], r: 40, do: "drink", plain: true },
            mere_meadow: { at: [1330, -90], r: 110, do: "graze", plain: true }, mere_meadow2: { at: [1600, -80], r: 90, do: "graze", plain: true }, mere_south: { at: [1360, 640], r: 90, do: "graze", plain: true }, mere_east: { at: [1185, 330], r: 80, do: "drink", plain: true },
            mere_shallows: { at: [950, -120], r: 80, do: "wallow", plain: true }, mere_shallows2: { at: [940, 100], r: 80, do: "wallow", plain: true }, mere_west: { at: [-560, -250], r: 100, do: "wallow", plain: true }, west_meadow: { at: [-760, -420], r: 100, do: "graze", plain: true },
        }, trails: [],
        herds: [
            { species: "stag", n: 12, haunts: ["m0"], leash: 60 }, { species: "stag", n: 12, haunts: ["m1"], leash: 60 }, { species: "stag", n: 12, haunts: ["m2"], leash: 60 }, { species: "stag", n: 12, haunts: ["m3"], leash: 60 }, { species: "stag", n: 12, haunts: ["m4"], leash: 60 }, { species: "stag", n: 12, haunts: ["m5"], leash: 60 }, { species: "stag", n: 12, haunts: ["m6"], leash: 60 }, { species: "stag", n: 12, haunts: ["m7"], leash: 60 }, { species: "stag", n: 12, haunts: ["m8"], leash: 60 }, { species: "stag", n: 12, haunts: ["m9"], leash: 60 }, { species: "stag", n: 12, haunts: ["m10"], leash: 60 }, { species: "stag", n: 12, haunts: ["m11"], leash: 60 }, { species: "stag", n: 12, haunts: ["m12"], leash: 60 }, { species: "stag", n: 12, haunts: ["m13"], leash: 60 }, { species: "stag", n: 12, haunts: ["m14"], leash: 60 }, { species: "stag", n: 12, haunts: ["m15"], leash: 60 }, { species: "stag", n: 12, haunts: ["m16"], leash: 60 }, { species: "stag", n: 12, haunts: ["m17"], leash: 60 }, { species: "stag", n: 12, haunts: ["m18"], leash: 60 },
            { species: "stag", n: 1, haunts: ["crown_mouth"], stay: true, size: 4.3, pale: true }, { species: "stag", n: 1, haunts: ["crown_mere"], stay: true, size: 4.3, pale: true },
            { species: "stag", n: 40, haunts: ["strip_end", "shore_flat"] }, { species: "stag", n: 22, haunts: ["strip_side"] },
            { species: "stag", n: 16, haunts: ["run_low"], leash: 60 }, { species: "stag", n: 16, haunts: ["run_mid"], leash: 60 }, { species: "stag", n: 14, haunts: ["run_high"], leash: 60 }, { species: "stag", n: 20, haunts: ["cleft_bank"], leash: 60 }, { species: "buffalo", n: 14, haunts: ["run_pool"], leash: 60 }, { species: "stag", n: 26, haunts: ["south_flat", "south_meadow"] }, { species: "stag", n: 22, haunts: ["north_glade", "north_far"] },
            { species: "buffalo", n: 16, haunts: ["mouth_north"], leash: 60 },
            { species: "stag", n: 44, haunts: ["mere_meadow", "mere_meadow2", "mere_east"] }, { species: "stag", n: 30, haunts: ["mere_south", "mere_east"] }, { species: "stag", n: 24, haunts: ["west_meadow"] },
            { species: "buffalo", n: 24, haunts: ["mere_shallows", "mere_shallows2"] }, { species: "buffalo", n: 20, haunts: ["mere_west"] },
            { species: "sauropod", n: 4, young: 1, haunts: ["shallows"], stay: true, hours: [4.5, 7.5] },
            { species: "dragon", n: 2, least: 2, haunts: ["dryslope"], stay: true }, { species: "iguana", n: 5, haunts: ["riverbank"], stay: true }, { species: "iguana_shore", n: 7, haunts: ["blackrocks"], stay: true },
        ],
        perches: [
            { id: "driftlog", at: [-3560.2, 972.9], hd: 4.59 }, { id: "driftlog", at: [-3550.5, 970.9], hd: 5.13 },
            { id: "searock", at: [-3735.5, 797], hd: 0.3 }, { id: "searock", at: [-3738, 805.5], hd: 1.9 }, { id: "searock", at: [-3734.5, 788], hd: 1.7 },
        ],
        // short pale grass where the herds stand, with trampled pieces in it, ragged (no shape to it): [x, z, r]
        grazed: [[1969, -375, 90], [1349, -514, 90], [401, -436, 90], [-104, -53, 90], [23, 1018, 90], [566, 1818, 90]],
        // lines of sight from the way to the herds, kept free of trees: [from x, z, to x, z, half width]
        vistas: [[1969, -375, 1970, -375, 100], [1349, -514, 1350, -514, 100], [401, -436, 402, -436, 100], [-104, -53, -103, -53, 100], [23, 1018, 24, 1018, 100], [566, 1818, 567, 1818, 100], [2209, -101, 1969, -375, 50], [1701, -420, 1349, -514, 50], [518, -781, 401, -436, 50], [172, -290, -104, -53, 50], [-275, 813, 23, 1018, 50], [361, 1516, 566, 1818, 50]],
        // ground trodden bare: [x, z, r]
        bare: [[760, 700, 17], [60, -330, 19], [-3586, 759, 25]],   // (the last: where the dragons lie, or the grass would hide them)
        // the lights of the grove: plants that glow after dark
        glow: [{ x: 100, z: -1250, r: 165, n: 420 }, { x: 100, z: -1250, r: 420, n: 700, trees: true }],
        // the animals: model (of the pack), how many, where [x, z], over what radius r, and how they move (world/wildlife.js):
        //   circle  birds going round at height y (over the ground, or over the water by abs: true), each on its own ring;
        //           stir: they scatter up and out as an aircraft comes near
        //   swim, stand, crawl, flutter
        life: [
            { model: "gull_flying", n: 320, at: [-160, -3930], r: 330, y: [24, 200], abs: true, move: "circle", ring: [25, 130], speed: 11, stir: 420, size: 3, tint: "#f4f4f0" },
            { model: "gull_flying", n: 26, at: [-3950, 1000], r: 260, y: [14, 60], abs: true, move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 1.3 },
            { model: "gull_flying", n: 30, at: [3900, 3330], r: 200, y: [100, 170], abs: true, move: "circle", ring: [25, 80], speed: 10, stir: 300, size: 1.3 },
            { model: "eagle_soaring", n: 3, at: [-1500, 420], r: 260, y: [560, 700], abs: true, move: "circle", ring: [90, 180], speed: 13, size: 1.7 },
            // eagles low in the air that rises off the walls: a glider or a slow aircraft can turn with them
            { model: "eagle_soaring", n: 5, at: [-3320, 420], r: 140, y: [110, 230], abs: true, move: "circle", ring: [50, 120], speed: 13, size: 2.2 },
            { model: "eagle_soaring", n: 5, at: [1520, 420], r: 200, y: [430, 560], abs: true, move: "circle", ring: [70, 160], speed: 13, size: 2.2 },
            { model: "eagle_soaring", n: 2, at: [2300, -900], r: 300, y: [900, 1100], abs: true, move: "circle", ring: [120, 220], speed: 13, size: 1.7 },
            { model: "songbird", n: 60, at: [330, 1010], r: 420, y: [30, 62], move: "circle", ring: [8, 40], speed: 8, stir: 220, size: 2.4, tint: "#f0d050" },
            { model: "songbird", n: 40, at: [-2300, 700], r: 330, y: [40, 90], move: "circle", ring: [10, 50], speed: 9, stir: 220, size: 2.6, tint: "#e05038" },
            { model: "heron", n: 16, at: [930, -60], r: 220, move: "flush", roost: "water", y: [8, 28], ring: [25, 80], speed: 8, wake: 260, size: 1.6 },
            { model: "heron", n: 6, at: [2350, -2780], r: 250, move: "flush", roost: "water", y: [8, 28], ring: [25, 70], speed: 8, wake: 260, size: 1.6 },
            { model: "duck", n: 26, at: [640, 330], r: 160, move: "swim", speed: 0.35, size: 1.3 }, { model: "duck", n: 14, at: [2350, -2780], r: 120, move: "swim", speed: 0.3, size: 1.3 },
            // white egrets that sit in the trees and go up as one when an aircraft comes by (life/flocks.js): both ways out of Landfall,
            // by the Veil, under Mere Strip and on the lake's far shore
            { model: "gull_flying", n: 150, at: [-3600, 760], r: 110, move: "flush", roost: [7, 15], y: [12, 55], ring: [30, 110], speed: 11, wake: 460, size: 3, tint: "#ffffff" },
            { model: "gull_flying", n: 90, at: [-3560, 1180], r: 100, move: "flush", roost: [7, 15], y: [15, 60], ring: [30, 100], speed: 11, wake: 280, size: 3, tint: "#ffffff" },
            { model: "gull_flying", n: 110, at: [-3630, -150], r: 90, move: "flush", roost: [7, 15], y: [12, 55], ring: [30, 100], speed: 11, wake: 300, size: 3, tint: "#ffffff" },
            { model: "gull_flying", n: 260, at: [-1990, 640], r: 190, move: "flush", roost: [8, 16], y: [30, 120], ring: [40, 150], speed: 11, wake: 420, size: 3, tint: "#ffffff" },
            { model: "gull_flying", n: 140, at: [1080, -260], r: 110, move: "flush", roost: [7, 15], y: [15, 70], ring: [30, 120], speed: 11, wake: 300, size: 3, tint: "#ffffff" },
            { model: "gull_flying", n: 110, at: [-420, -620], r: 110, move: "flush", roost: [7, 15], y: [15, 70], ring: [30, 120], speed: 11, wake: 340, size: 3, tint: "#ffffff" },
            { model: "gull_flying", n: 70, at: [-365, -1180], r: 60, move: "flush", roost: [7, 15], y: [15, 60], ring: [30, 100], speed: 11, wake: 340, size: 3, tint: "#ffffff" },
            { model: "gull_flying", n: 70, at: [909, 544], r: 60, move: "flush", roost: [7, 15], y: [15, 60], ring: [30, 100], speed: 11, wake: 340, size: 3, tint: "#ffffff" },
            { model: "gull_flying", n: 70, at: [1045, -811], r: 60, move: "flush", roost: [7, 15], y: [15, 60], ring: [30, 100], speed: 11, wake: 340, size: 3, tint: "#ffffff" },
            { model: "gull_flying", n: 70, at: [281, -1303], r: 60, move: "flush", roost: [7, 15], y: [15, 60], ring: [30, 100], speed: 11, wake: 340, size: 3, tint: "#ffffff" },
            { model: "gull_flying", n: 70, at: [625, 1005], r: 60, move: "flush", roost: [7, 15], y: [15, 60], ring: [30, 100], speed: 11, wake: 340, size: 3, tint: "#ffffff" },
            { model: "gull_flying", n: 70, at: [2332, -319], r: 60, move: "flush", roost: [7, 15], y: [15, 60], ring: [30, 100], speed: 11, wake: 340, size: 3, tint: "#ffffff" },
            { model: "gull_flying", n: 70, at: [2679, -2965], r: 60, move: "flush", roost: [7, 15], y: [15, 60], ring: [30, 100], speed: 11, wake: 340, size: 3, tint: "#ffffff" },
            { model: "gull_flying", n: 70, at: [-647, -3978], r: 60, move: "flush", roost: [7, 15], y: [15, 60], ring: [30, 100], speed: 11, wake: 340, size: 3, tint: "#ffffff" },
            { model: "gull_flying", n: 70, at: [-3610, -2593], r: 60, move: "flush", roost: [7, 15], y: [15, 60], ring: [30, 100], speed: 11, wake: 340, size: 3, tint: "#ffffff" },
            { model: "gull_flying", n: 70, at: [-4230, -1295], r: 60, move: "flush", roost: [7, 15], y: [15, 60], ring: [30, 100], speed: 11, wake: 340, size: 3, tint: "#ffffff" },
            // white birds wheeling low along the ordinary way round, so that something moves ahead wherever one flies
            { model: "gull_flying", n: 22, at: [-3500, 890], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-3054, 805], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-2392, 715], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-1761, 568], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-1120, 338], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-465, 99], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [74, -224], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [457, 206], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [804, 692], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [956, 132], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [1418, -337], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [1217, -846], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [710, -1175], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [91, -1136], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-385, -625], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [668, 1128], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [820, 1811], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [2750, -909], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [2622, -1597], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [2494, -2285], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [2539, -2892], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [2760, -3455], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [2171, -3736], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [1538, -4034], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [910, -4260], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [210, -4260], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-435, -4159], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-1105, -3959], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-1776, -3758], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-2447, -3557], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-3035, -3191], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-3630, -2823], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-4225, -2454], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-4553, -1960], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-4583, -1260], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-4613, -561], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-4610, 80], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            { model: "gull_flying", n: 22, at: [-4198, 646], r: 60, y: [30, 85], move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 3.6, tint: "#f4f4f0" },
            // herons wading in Veil Run, up and off as the aircraft comes down the river
            { model: "heron", n: 16, at: [-3560, 940], r: 90, move: "flush", roost: "water", y: [8, 28], ring: [25, 70], speed: 8, wake: 260, size: 1.6 },
            { model: "butterfly_a", n: 50, at: [905, 2525], r: 80, y: [0.5, 3.5], move: "flutter", size: 1.6 }, { model: "butterfly_b", n: 40, at: [760, 700], r: 45, y: [0.5, 3], move: "flutter", size: 1.6 }, { model: "butterfly_b", n: 40, at: [1440, -430], r: 90, y: [0.5, 3], move: "flutter", size: 1.6 },
            { model: "crab", n: 24, at: [-3860, 1060], r: 120, move: "crawl", where: "beach", size: 1.4 }, { model: "seal_on_rock", n: 5, at: [-3700, 2860], r: 130, move: "stand", where: "beach", size: 1.1 },
        ],

    },
    {
        key: "blank", name: "The Blank", n: 910, type: "tropical", clue: "choir", look: "basin", whole: true,
        // (the colour of its shallows)
        water: [0.1, 0.48, 0.46],
        land: { green: [[-2020, -160, 950, 0.75], [-1150, 420, 560, 0.6], [-2130, -1200, 300, 0.8]] },   // (deeper soil: [x, z, how far, how much steeper turf holds])
        blurb: "every chart leaves it white, with one note: no soundings",
        at: [35500, -9000], R: 6500, top: 1290, seed: 5603,
        relief: [
            { op: "coast", cap: 30, ring: [[0, 4950, 300], [22, 5350, 340], [46, 4800, 280], [64, 4350, 120], [78, 4120, 0], [91, 4400, 110], [110, 5050, 310], [135, 5450, 340], [165, 5250, 300], [195, 4850, 310], [225, 5350, 340], [255, 5650, 310], [282, 5250, 270], [310, 4750, 310], [335, 5250, 340]] },
            { op: "crown", x: 0, z: 0, floor: 60, inner: 820,
                ring: [[0, 4050, 640], [28, 4150, 780], [50, 3950, 560], [66, 3750, 360], [78, 3620, 74], [90, 3750, 330], [106, 4000, 600], [130, 4200, 840], [160, 4050, 690], [190, 4200, 900], [220, 4250, 740], [250, 4150, 960], [280, 4050, 740], [310, 4250, 880], [335, 4150, 620]] },
            { op: "flutes", x: 0, z: 0, n: 62, amp: 190, fine: 80 },
            // the Elder, the mountain in the middle of the valley's western half, and the hills at its feet
            { op: "horn", x: -1500, z: -500, h: 1240, r: 980, foot: 0.1, ribs: 3, turn: 30, pow: 1.6,
                crag: { cap: 1085, pow: 1.55, gully: 125, fine: 30, ledge: [215, 0.52, 0.5], arms: [[0, 0.82], [35, 1.22], [75, 0.8], [118, 0.92], [150, 1.18], [195, 0.78], [232, 1.02], [268, 1.25], [315, 0.84]], tops: [[10, -15, 1250, 150], [-88, 40, 1170, 105], [74, 62, 1125, 100], [-22, -118, 1100, 105], [-175, 92, 1030, 100], [150, 18, 1000, 95]] } },
            // round it: a rounded hill with a rock crown, a sharp crest with a saddle, and a tilted block whose long green back runs south
            { op: "dome", x: -2020, z: -160, h: 800, r: 980, crown: [930, 210], humps: [[-330, 260, 520, 380], [240, 330, 470, 330]] },
            { op: "horn", x: -1080, z: -960, h: 900, r: 640, foot: 0.1, ribs: 3, turn: 70, pow: 1.5,
                crag: { cap: 775, pow: 1.45, gully: 90, fine: 24, ledge: [170, 0.5, 0.45], arms: [[10, 1.2], [60, 0.82], [105, 1.15], [160, 0.8], [215, 1.0], [262, 0.84], [310, 1.12], [345, 0.95]], tops: [[0, 0, 908, 110], [58, -64, 845, 82], [-62, 44, 812, 80], [104, -126, 750, 85]] } },
            { op: "crest", path: [[-1470, -1540, 330, 380], [-1650, -1330, 690, 500], [-1790, -1190, 860, 540], [-1970, -1020, 500, 480], [-2170, -860, 790, 520], [-2470, -640, 330, 400]] },
            { op: "tilt", x: -1330, z: 40, back: 158, face: 1.9, wide: 85, side: 0.95, slope: [[0, 590], [200, 470], [620, 385], [960, 60], [1060, -40]] },
            { op: "horn", x: -900, z: -1700, h: 720, r: 760, foot: 0.1, ribs: 4, turn: 50, pow: 1.2 },
            { op: "horn", x: -2250, z: 900, h: 830, r: 860, foot: 0.1, ribs: 3, turn: 10, pow: 1.25 },
            { op: "horn", x: 1250, z: -2350, h: 430, r: 520, foot: 0.12, ribs: 5, turn: 15, pow: 1.1 },
            { op: "horn", x: 500, z: 2900, h: 390, r: 430, foot: 0.12, ribs: 3, turn: 70, pow: 1.1 },
            // the northern terrace, a forest a hundred metres up behind its own cliff, and the ridge that hides the tar
            { op: "table", x: 250, z: -2950, wall: 2.6, ring: [[0, 900, 168], [50, 1400, 165], [85, 1750, 160], [112, 1500, 158], [140, 1080, 160], [170, 830, 162], [200, 960, 160], [232, 1250, 164], [262, 1900, 172], [300, 1500, 170], [332, 1000, 168]] },
            { op: "ridge", path: [[900, 2250, 150, 330], [1500, 1900, 210, 360], [1950, 1350, 190, 330], [2350, 1000, 120, 260]], pow: 1.3 },
            { op: "rough", scale: 640, amp: 95 },
            { op: "bands", step: 92, k: 0.32, above: 150 },
            // the smooth slab in the north-eastern wall, cracked into buttresses and steps
            { op: "crack", x: 2715, z: -2318, r: 430, gully: 38, size: 110, ledge: [46, 0.6], above: 40 },
            { op: "edge", x: 2675, z: -2287, out: 229, half: 230, block: 44, drop: 62, ease: 165 },
            // the meadow on the tilted block's back, even enough to land a bush plane or a helicopter on
            { op: "bench", path: [[-1257, 221, 472, 24], [-1231, 286, 462, 34], [-1201, 360, 456, 38], [-1171, 434, 452, 36], [-1143, 504, 431, 20]], ease: 46, even: 1 },
            // the ridge's northern flank: a deep green gully down from the saddle, and beside it a ledge with trees
            { op: "cut", path: [[-1975, -1035, 480, 8], [-2070, -1130, 395, 14], [-2160, -1230, 290, 20], [-2245, -1325, 170, 26], [-2310, -1400, 95, 34]], wall: 1 },
            { op: "bench", path: [[-1745, -1470, 516, 12], [-1822, -1412, 497, 34], [-1880, -1352, 499, 22], [-1935, -1312, 484, 36], [-1995, -1235, 464, 15]], ease: 24 },
            { op: "rough", scale: 140, amp: 12 },
            { op: "rolls", scale: 620, amp: 34 },
            // teeth of rock standing in the northern forest
            { op: "pillars", x: 900, z: -2500, r: 1150, cell: 520, chance: 0.55, h: [130, 330], w: [46, 95], clear: [[250, -1500, 520], [1500, -900, 700]] },
            { op: "pillars", x: -700, z: 2500, r: 900, cell: 480, chance: 0.5, h: [120, 290], w: [42, 90] },
            // the hollows the three long falls drop into
            { op: "hollow", x: 753, z: -3497, r: 130, floor: 168, wall: 7 },
            { op: "hollow", x: -2773, z: 2432, r: 130, floor: 96, wall: 7 },
            { op: "hollow", x: -3298, z: -1841, r: 125, floor: 104, wall: 7 },
            { op: "hollow", x: 835, z: -1960, r: 78, floor: 65, wall: 7 },
            // the flats round the lake, where the herds are: kept gentle
            { op: "plate", x: 1500, z: -650, r: 620, h: 62, ease: 420 },
            { op: "plate", x: 700, z: 1900, r: 380, h: 64, ease: 420 },
            { op: "plate", x: -350, z: 650, r: 260, h: 66, ease: 380 },
            // the nesting ground, a shelf above the plain, and the narrow valley behind the Elder
            { op: "plate", x: -330, z: -2420, r: 170, h: 172, ease: 200 },
            { op: "cut", path: [[-650, 1250, 78, 60], [-1250, 1500, 96, 55], [-1750, 1950, 124, 60], [-1950, 2500, 160, 90]], wall: 2.2 },
            { op: "plate", x: 2150, z: 1750, r: 170, h: 60, ease: 260 },
        ],
        rivers: [
            { id: "out", name: "the way in", depth: 2, wall: 0.9, bank: 190, path: [[1980, 420, 52, 30], [2450, 250, 44, 34], [2850, -150, 34, 34], [3180, -560, 23, 36], [3540, -745, 12, 42], [3850, -800, 3.2, 52], [4300, -900, 0.2, 80]] },
            { id: "elder", name: "the Elder's stream", depth: 1.2, wall: 1.1, bank: 40, path: [[-640, 60, 78, 10], [-380, 330, 66, 12], [-60, 480, 57, 14], [240, 560, 52.2, 18]] },
            { id: "terrace", name: "the terrace stream", depth: 1.4, wall: 1.3, bank: 26, path: [[745, -3400, 168.8, 12], [690, -3100, 168, 12], [770, -2750, 167.3, 12], [730, -2400, 166.6, 13], [825, -2075, 165.4, 12]] },
            { id: "plain", name: "the plain stream", depth: 1.1, wall: 0.8, bank: 60, path: [[838, -1925, 64.4, 11], [760, -1650, 62.5, 11], [980, -1250, 60, 12], [1010, -850, 57.6, 13], [1200, -520, 55, 14], [1290, -180, 52.4, 20], [1300, -60, 52.1, 24]] },
            { id: "south", name: "the south stream", depth: 1.1, wall: 0.35, bank: 40, path: [[-2680, 2350, 96.8, 10], [-2200, 2260, 92, 11], [-1500, 2080, 84, 12], [-820, 1680, 70, 13], [-260, 1130, 57.5, 14], [40, 800, 52.2, 20]] },
        ],
        falls: [
            { id: "north", name: "the Long Fall", lip: [793, 517, -3680], foot: [773, 169, -3590], width: 26 },
            { id: "west", name: "the West Fall", lip: [-3478, 623, -1941], foot: [-3383, 105, -1888], width: 18 },
            { id: "south", name: "the South Fall", lip: [-2918, 452, 2559], foot: [-2846, 97, 2496], width: 16 },
            { id: "step", name: "the Step", lip: [828, 165.3, -2070], foot: [831, 64.6, -2022], width: 24 },
        ],
        lakes: [
            { id: "long", name: "the Long Water", x: 1050, z: 560, level: 52, depth: 26, ring: [[0, 380], [20, 560], [40, 830], [58, 760], [78, 1010], [96, 1090], [116, 820], [134, 470], [152, 610], [172, 800], [190, 640], [212, 470], [236, 640], [256, 1050], [274, 1160], [292, 760], [315, 470], [338, 520]] },
            { id: "high", name: "the High Pool", x: 750, z: -3500, level: 169, depth: 9, ring: [[0, 112], [50, 104], [100, 122], [150, 108], [200, 124], [260, 106], [310, 118]] },
            { id: "west", name: "the West Pool", x: -3298, z: -1841, level: 105, depth: 7, ring: [[0, 98], [70, 112], [150, 100], [230, 114], [300, 104]] },
            { id: "south", name: "the South Pool", x: -2773, z: 2432, level: 97, depth: 7, ring: [[0, 104], [70, 114], [150, 100], [230, 112], [300, 106]] },
            { id: "step", name: "the Step Pool", x: 835, z: -1960, level: 64.6, depth: 5, ring: [[0, 66], [80, 58], [160, 62], [240, 56], [310, 64]] },
            { id: "tar1", name: "the tar", x: 2120, z: 1700, level: 60, depth: 1.5, hot: true, tar: true, ring: [[0, 34], [28, 41], [55, 24], [88, 29], [118, 22], [150, 40], [184, 33], [212, 25], [240, 36], [268, 27], [305, 42], [334, 26]] },
            { id: "tar2", name: "the tar", x: 2200, z: 1800, level: 60, depth: 1.2, hot: true, tar: true, ring: [[0, 19], [35, 26], [70, 16], [105, 27], [150, 18], [195, 22], [230, 13], [275, 25], [320, 16]] },
        ],
        isletsInLake: [],
        places: [
            // the island's own place is the only strip it has, and nobody made it: a gravel bar along the river's bend
            { key: "bar", main: true, unmarked: true, name: "The Blank", x: 2672, z: 196, hdg: 45, len: 420, surf: "gravel", slope: -0.012, elev: 47 },
        ],
        wind: { from: 80, spd: 2.6 },
        solids: [], 
        mists: [
            // the cloud that never leaves the walls (ring: how far out from the walls' crest, and the bearings it leaves open),
            // and the bank across the river's mouth, which lifts for an hour or three after first light
            { ring: 330, gap: [60, 96], y: 470, h: 460, n: 190, size: 800, wide: 1.9, strength: 0.8, kind: 4 },
            { ring: -40, gap: [64, 92], y: 900, h: 260, n: 120, size: 640, wide: 2.1, strength: 0.62, kind: 4 },
            { x: 4550, z: -960, y: 190, r: 900, h: 330, n: 46, size: 620, wide: 1.8, strength: 0.8, kind: 5 },
            { x: 1050, z: 520, y: 60, r: 950, h: 16, n: 60, size: 160, wide: 2.8, strength: 0.36, kind: 1 }, { x: 2900, z: 100, y: 52, r: 700, h: 18, n: 24, size: 140, wide: 2.6, strength: 0.3, kind: 1 },
            { x: 1500, z: -800, y: 72, r: 800, h: 12, n: 30, size: 150, wide: 3, strength: 0.26, kind: 1 }, { x: 0, z: -2900, y: 190, r: 1100, h: 30, n: 36, size: 170, wide: 2.6, strength: 0.32, kind: 1 },
            { x: 2150, z: 1750, y: 62, r: 90, h: 6, n: 12, size: 24, wide: 1.2, strength: 0.1, kind: 2 },
        ],
        // elders: trees by themselves, far bigger than the rest: [x, z, how many times its kind's size]
        woods: { slope: [0.8, 0.6], line: [820, 1120], giants: 0.1, palms: 90, elders: [[-2850, -1550, 7]], bloom: 0.97, stars: 0.07, plains: [[1500, -700, 760], [600, -850, 420], [850, 2000, 420], [-350, 650, 325], [1720, 2340, 330], [2680, 200, 330]], glades: [[220, -260, 140], [1700, -130, 120], [460, 1300, 140], [40, -90, 170], [-60, 1060, 150], [270, 1440, 170], [640, -1560, 180], [560, 1700, 140], [-1232, 290, 105], [-1175, 430, 150], [-1110, 590, 130], [-2850, -1550, 92], [880, -2760, 26], [1720, 2340, 330], [1500, -700, 760, 0.8], [600, -850, 420, 0.7], [850, 2000, 420, 0.7], [-350, 650, 330, 0.5], [-330, -2420, 210], [2680, 200, 330], [2140, 1720, 300], [1000, 1480, 200], [2170, 170, 200], [1380, -140, 260], [420, -420, 190]], groves: [[-300, -2900, 900, 0.2], [-900, 2400, 600, 0.2]] },
        // where the animals go: a haunt each, r m across, for what they do there; and the trails they have worn between them
        haunts: {
            northshore: { at: [1420, -190], r: 150, do: "drink" }, eastshore: { at: [2170, 150], r: 90, do: "drink" }, southshore: { at: [1010, 1500], r: 110, do: "drink" }, westshore: { at: [-110, 660], r: 90, do: "drink" },
            plain: { at: [1520, -780], r: 330, do: "graze" }, plainwest: { at: [560, -880], r: 220, do: "graze" }, meadow: { at: [820, 2020], r: 230, do: "graze" }, mid: { at: [-380, 640], r: 170, do: "graze" },
            northfoot: { at: [640, -1560], r: 130, do: "graze" }, tar: { at: [2010, 1880], r: 110, do: "graze" }, lair: { at: [-1760, 1960], r: 50, do: "rest" }, nests: { at: [-330, -2420], r: 120, do: "rest" }, lake: { at: [1050, 520], r: 330, do: "swim" },
            // (open ground under the ways a pilot takes, where some of them always are)
            barplain: { at: [1422, -354], r: 120, do: "graze" }, fordplain: { at: [730, -638], r: 130, do: "graze" }, midwood: { at: [501, -449], r: 110, do: "graze" },
            saddle: { at: [-245, 614], r: 100, do: "graze" }, southwood: { at: [414, 1415], r: 120, do: "graze" }, westrun: { at: [726, 2180], r: 110, do: "graze" },
            barwalk: { at: [2230, 120], r: 90, do: "graze" }, midwalk: { at: [447, -371], r: 90, do: "graze" }, southwalk: { at: [-397, 844], r: 90, do: "graze" },
            stripside: { at: [2390, 265], r: 70, do: "graze" },
            meet0: { at: [1969, -375], r: 60, do: "graze" }, meet1: { at: [1349, -514], r: 60, do: "graze" }, meet2: { at: [401, -436], r: 60, do: "graze" }, meet3: { at: [-104, -53], r: 60, do: "graze" }, meet4: { at: [23, 1018], r: 60, do: "graze" }, meet5: { at: [566, 1818], r: 60, do: "graze" },
            barslope: { at: [2640, 318], r: 22, do: "rest" }, barbank: { at: [2544, 194], r: 20, do: "rest" }, mouthsand: { at: [3764, -722], r: 22, do: "rest" }, mouthrocks: { at: [4064, -752], r: 20, do: "rest" },
        },
        trails: [
            ["northshore", [1450, -480], "plain"], ["plain", [1180, -980], [860, -920], "plainwest"], ["plainwest", [520, -1220], "northfoot"], ["northshore", [1800, -230], [2040, -40], "eastshore"],
            ["eastshore", [2280, 340], [2290, 560], [2310, 760], [2480, 960], [2590, 1130], [2660, 1380], [2520, 1700], [2320, 1980], "tar"], ["tar", [1800, 2330], [1400, 2560], [1080, 2330], "meadow"], ["meadow", [960, 1720], "southshore"], ["meadow", [380, 1790], [60, 1380], [-190, 960], "mid"],
            ["midwood", "midwalk"], ["mid", [-240, 680], "westshore"], ["mid", [-760, 1080], [-1200, 1500], "lair"], ["plainwest", [160, -420], [-120, 60], [-330, 330], "mid"],
        ],
        // ground trodden bare: [x, z, r]
        bare: [[-330, -2420, 60], [-300, -2370, 40], [2150, 1750, 95], [2230, 1810, 60], [2641, 320, 25], [3762, -724, 25]],   // (the last two: where the dragons lie)
        // the great animals (src/life/herds.js): how many of which, and the haunts each herd goes between. young: that many of their
        // young with them; stay: they never leave; rings: the circles flown, [x, z, height, radius, way round]
        herds: [
            { species: "sauropod", n: 10, young: 3, haunts: ["northshore", "plain", "eastshore"], hue: 0.2 },
            { species: "sauropod", n: 6, young: 2, haunts: ["mid", "westshore", "meadow"], hue: 0.9 },
            { species: "duckbill", n: 40, haunts: ["plain", "northshore", "plainwest", "northfoot"], hue: 0.15 },
            { species: "duckbill", n: 18, haunts: ["southshore", "meadow", "mid"], hue: 0.7 },
            { species: "duckbill", n: 7, haunts: ["nests"], stay: true, size: 1.55 },
            { species: "horned", n: 13, haunts: ["meadow", "mid", "westshore"], hue: 0.45 },
            { species: "horned", n: 9, haunts: ["plainwest", "northfoot", "plain"], hue: 0.6 },
            { species: "armoured", n: 3, haunts: ["tar"], stay: true }, { species: "armoured", n: 2, haunts: ["northfoot", "plainwest"] },
            { species: "runner", n: 16, haunts: ["eastshore", "northshore", "plain"] }, { species: "runner", n: 12, haunts: ["tar", "meadow"] },
            { species: "hunter", n: 1, haunts: ["lair", "mid", "westshore"] },
            { species: "skysail", n: 9, at: [2700, -1500], rings: [[2550, -1500, 300, 260, 1], [2200, -1900, 380, 330, -1], [1500, 200, 260, 420, 1], [700, -2900, 420, 380, 1], [-2300, 2000, 360, 300, -1]] },
            { species: "marine", n: 3, at: [1050, 520], r: 480 },
            // (the big lizards: src/life/lizards.js. On the dry ground above the bar, by the river beside it, and at its mouth)
            { species: "dragon", n: 2, least: 2, haunts: ["barslope"], stay: true }, { species: "iguana", n: 6, haunts: ["barbank"], stay: true },
            { species: "dragon", n: 1, haunts: ["mouthsand"], stay: true }, { species: "iguana_shore", n: 8, haunts: ["mouthrocks"], stay: true },
            // (those that stay where they are flown over. Last in the list: the herds above stand where they always have)
            // (the meetings along the ways a pilot takes: each on open ground beside the way, quiet stretches between)
            { species: "sauropod", n: 3, young: 2, haunts: ["meet0"], spread: 1.1, hue: 0.2, size: 1.45 },
            { species: "duckbill", n: 18, calves: 5, haunts: ["meet1"], spread: 1.4, hue: 0.7, size: 1.55 },
            { species: "horned", n: 11, calves: 3, haunts: ["meet2"], spread: 1.4, hue: 0.15, size: 1.37 },
            { species: "sauropod", n: 1, haunts: ["meet3"], hue: 0.05, size: 1.74 },
            { species: "runner", n: 16, haunts: ["meet4"], spread: 1.5, hue: 0.95, size: 1 }, { species: "hunter", n: 1, haunts: ["meet4"], size: 1.3 },
            { species: "duckbill", n: 30, calves: 8, haunts: ["meet5"], spread: 1.5, hue: 0.4, size: 1.55 },
            { species: "duckbill", n: 8, haunts: ["nests"], stay: true, size: 1.55 }, { species: "runner", n: 14, haunts: ["nests"], stay: true, size: 1 },
        ],
        // what they lie on: a heap of rocks, a log (assets/creatures: perches), and the way it lies (radians, as headings turn)
        perches: [
            { id: "driftlog", at: [2547.2, 190.3], hd: 4.98 }, { id: "driftlog", at: [2539.3, 196.5], hd: 5.61 },
            { id: "searock", at: [4064, -752], hd: 3.49 }, { id: "searock", at: [4061.5, -743.5], hd: 5.09 }, { id: "searock", at: [4065, -761], hd: 2.34 },
        ],
        // the hidden things. see: found by seeing an animal of that species close enough (src/data/creatures.js), or by flying
        // with one beside you
        finds: [
            { id: "longnecks", name: "The Longnecks", at: [1420, -190], how: "see", species: "sauropod", coins: 80, hint: "Something stands at the lake that is too tall to be a tree. It moved.", text: "Ten metres to the top of the head. They looked up, and went on drinking." },
            { id: "callers", name: "The Callers", at: [1520, -780], how: "see", species: "duckbill", coins: 60, hint: "A horn note carries over the northern plain. Another answers.", text: "Combs like organ pipes, each with a note of its own. When one runs, they all run." },
            { id: "ringfrills", name: "The Ringfrills", at: [820, 2020], how: "see", species: "horned", coins: 60, hint: "The grass south of the lake is cropped as short as a lawn.", text: "They turned to face us, shoulder to shoulder, the way they must have faced everything for a very long time." },
            { id: "wing", name: "Off Your Wing", at: [2550, -1500], how: "see", species: "skysail", coins: 120, hint: "White streaks run down the walls by the river mouth. Fly past slowly. Fly straight.", text: "Ten metres from tip to tip, close enough to see it blink. It wanted to know what we were." },
            { id: "nests", name: "The Nesting Shelf", at: [-330, -2420], how: "near", r: 300, agl: 230, coins: 80, hint: "The callers go up to the northern forest one at a time, and come back one at a time.", text: "Sixteen bowls of mud, and in each a clutch of eggs turned to the sun." },
            { id: "deep", name: "What Lives in the Lake", at: [1050, 520], how: "see", species: "marine", coins: 100, hint: "Rings spread on the Long Water with no wind to make them. Wait for it to breathe.", text: "A neck, a back like an upturned boat, and one look. Then only the rings." },
            { id: "tar", name: "The Black Pools", at: [2150, 1750], how: "near", r: 280, agl: 190, coins: 60, hint: "Behind the ridge in the south-east the ground shines, and nothing drinks there.", text: "Tar, still bubbling. What wandered in is in there yet." },
            { id: "prints", name: "The Great Prints", at: [1700, 2420], how: "near", r: 330, agl: 200, coins: 90, hint: "Follow the open ground west from the black pools, and look down.", text: "Each one the length of a car. We measured the stride twice. Nothing we have seen in this valley made them." },
            { id: "hunter", name: "The Cinderjaw", at: [-1760, 1960], how: "see", species: "hunter", coins: 120, hint: "Watch which way the herds are all looking.", text: "It did not run from the engine. It looked up, and remembered us." },
            { id: "amber", name: "The Amber Wall", at: [2750, 2690], how: "near", r: 420, agl: 420, coins: 80, hint: "For a minute or two each evening one place in the south-east wall burns like a lamp.", text: "Gold resin by the ton, run down and set hard before there were people. There are wings in it." },
            { id: "survey", name: "The Last Survey", at: [880, -2760], how: "near", r: 220, agl: 170, coins: 110, hint: "Camp Nine's second aircraft was never accounted for. It carried the good camera.", text: "In the map case, dry as the day it was drawn: this whole valley, and every name in it. Under the last one: 'We are not going to tell them.'" },
            { id: "elder", name: "The Elder Tree", at: [-2850, -1550], how: "near", r: 320, agl: 330, coins: 110, hint: "West of the mountain, where a thin fall comes down, one crown stands a hundred metres over the others.", text: "It was old when the walls were new. The lights come out under it after dark, as they do in the north trees of Veilcrown." },
        ],
        complete: { coins: 1000, text: "All twelve. There is a blank page at the end of the log, for whoever comes next." },
        props: [
            { model: "aircraft_wreck", at: [880, -2760], y: 0.2, hdg: 120, tilt: [3, 5], s: 1 }, { pack: "crates_stack", at: [889, -2752], hdg: 40, s: 1.2 }, { pack: "tent", at: [894, -2768], hdg: 250, s: 1.7 }, { pack: "campfire_ring", at: [887, -2771], hdg: 0, s: 1.2 },
            // the drums somebody left at the end of the bar: the only fuel here
            { model: "drums_cluster", at: [2545, 372], hdg: 30, s: 1 },
        ],
        // made by script (world/epicfinds.js): nests with eggs, prints pressed in the mud (a path, the length of each and the stride), and
        // lumps of amber in the steep rock round a place
        relics: [
            { what: "nests", at: [-330, -2420], r: 62, n: 16 },
            { what: "prints", path: [[2080, 1980], [1960, 2200], [1790, 2400], [1580, 2530], [1330, 2600]], long: 4.6, stride: 15 },
            { what: "amber", at: [2750, 2690], r: 210, n: 150 },
            // (in the tar, at its level)
            { what: "seep", at: [2120, 1700], r: 34, n: 900 }, { what: "seep", at: [2200, 1800], r: 20, n: 440 },
            { what: "bones", at: [2113, 1706], y: 60, hdg: 40, size: 6 }, { what: "bones", at: [2206, 1795], y: 60, hdg: 250, size: 3.4 },
        ],
        glow: [{ x: -2850, z: -1550, r: 95, n: 260 }, { x: -2850, z: -1550, r: 60, n: 160, trees: true }],
        // the small animals (world/wildlife.js), as on Veilcrown
        life: [
            { model: "gull_flying", n: 60, at: [4300, -900], r: 420, y: [20, 160], abs: true, move: "circle", ring: [25, 110], speed: 11, stir: 420, size: 2, tint: "#f4f4f0" },
            { model: "songbird", n: 60, at: [420, 1500], r: 700, y: [30, 70], move: "circle", ring: [8, 40], speed: 8, stir: 220, size: 2.4, tint: "#f0d050" }, { model: "songbird", n: 50, at: [-300, -2700], r: 600, y: [34, 80], move: "circle", ring: [10, 50], speed: 9, stir: 220, size: 2.6, tint: "#58a8e0" },
            { model: "heron", n: 16, at: [1050, 520], r: 1100, move: "stand", where: "shore", size: 1.15 }, { model: "butterfly_a", n: 60, at: [-2850, -1550], r: 80, y: [0.5, 4], move: "flutter", size: 1.8 }, { model: "butterfly_b", n: 40, at: [2750, 370], r: 110, y: [0.5, 3], move: "flutter", size: 1.6 },
        ],
    },
    {
        key: "choir", name: "The Stone Choir", n: 920, type: "tropical", word: "veilcrown",
        // (the colour of its shallows)
        water: [0.15, 0.52, 0.58],
        blurb: "a crescent of cliffs round a bay of standing stones, and the stones hum",
        at: [29000, 9000], R: 4400, top: 670, seed: 5201, detail: 1.7, stone: "lime",
        relief: [
            { op: "coast", cap: 18, ring: [[0, 2900, 150], [18, 3050, 24], [35, 3150, 16], [48, 3500, 60], [58, 2950, 60], [68, 1700, 40], [80, 950, 20], [95, 560, 0], [115, 400, 0], [140, 400, 0], [165, 480, 0], [185, 800, 30], [198, 1500, 120], [208, 2950, 130], [218, 3250, 120], [230, 3150, 170], [255, 2800, 240], [280, 2900, 260], [300, 3100, 240], [318, 2900, 200], [338, 3000, 180]] },
            { op: "ridge", path: [[-1500, 2150, 260, 650], [-2050, 1200, 430, 850], [-2000, 100, 600, 950], [-1450, -1100, 640, 980], [-300, -1500, 560, 820], [700, -1500, 380, 640], [1700, -1750, 230, 560]], pow: 1.5 },
            { op: "rough", scale: 430, amp: 90 },
            // the Door: a gorge the sea runs through, from the outer coast to the bay
            { op: "cut", path: [[-3300, -2150, -14, 150], [-2500, -1900, -12, 80], [-1900, -1350, -10, 56], [-1250, -1150, -10, 52], [-700, -650, -12, 70], [-150, -150, -14, 120], [330, 270, -14, 170]], wall: 3.2 },
            // the fishers' cove, and the Well, where the sea comes in from below
            { op: "cut", path: [[-540, 1716, -12, 80], [-690, 1784, -7, 44], [-800, 1835, -5, 32], [-885, 1874, 2.4, 30]], wall: 5 },
            { op: "hollow", x: 1750, z: -1250, r: 84, floor: -6, wall: 8 },
            { op: "bands", step: 48, k: 0.4, above: 40 },
            { op: "rough", scale: 110, amp: 14 },
            // the fourteen pillars of the Nave, in pairs
            { op: "stack", x: -139, z: -318, h: 172, r: 62 },
            { op: "stack", x: -342, z: -95, h: 190, r: 70 },
            { op: "stack", x: 175, z: -55, h: 205, r: 66 },
            { op: "stack", x: -8, z: 185, h: 232, r: 72 },
            { op: "stack", x: 482, z: 202, h: 150, r: 58 },
            { op: "stack", x: 279, z: 426, h: 186, r: 64 },
            { op: "stack", x: 788, z: 459, h: 244, r: 74 },
            { op: "stack", x: 605, z: 700, h: 262, r: 78 },
            { op: "stack", x: 1110, z: 729, h: 176, r: 64 },
            { op: "stack", x: 907, z: 953, h: 150, r: 60 },
            { op: "stack", x: 1424, z: 993, h: 216, r: 68 },
            { op: "stack", x: 1241, z: 1233, h: 238, r: 72 },
            { op: "stack", x: 1738, z: 1256, h: 140, r: 58 },
            { op: "stack", x: 1535, z: 1480, h: 168, r: 62 },
            // and all the others
            { op: "pillars", x: 900, z: 900, r: 2500, cell: 400, chance: 0.85, h: [80, 330], w: [42, 96], clear: [[3020, 1362, 210], [3270, 1070, 230], [-650, 1750, 330], [1750, -1250, 260], [-427, -364, 265], [-250, -216, 265], [-74, -69, 265], [102, 79, 265], [278, 227, 265], [454, 375, 265], [631, 523, 265], [807, 671, 265], [983, 818, 265], [1159, 966, 265], [1335, 1114, 265], [1511, 1262, 265], [1688, 1410, 265], [1864, 1558, 265], [2040, 1705, 265], [1313, 51, 470], [2350, -500, 300], [300, 570, 300], [80, 1050, 430], [668, 1599, 400], [1810, 782, 330], [2650, 1850, 620], [394, -486, 260], [2100, 2050, 300]] },
            // the Lectern; the pillar with the hollow heart, open to the sky and to the sea on two sides; the Long Sand
            { op: "fin", path: [[1085, -105, 214, 140], [1300, 8, 214, 146], [1530, 132, 214, 140]] },
            { op: "stack", x: 668, z: 1599, h: 246, r: 196 },
            { op: "cut", path: [[500, 1800, -9, 34], [590, 1692, -9, 34], [628, 1647, -9, 58], [668, 1599, -9, 66], [708, 1551, -9, 58], [746, 1506, -9, 34], [836, 1398, -9, 34]], wall: 9 },
            { op: "fin", path: [[2350, 2150, 3, 70], [2600, 1870, 3, 85], [2830, 1560, 3, 70]] },
            // the Organist: five pipes; the garden's ledge under the Lectern; the two tops the bridge joins
            { op: "stack", x: 1706, z: 850, h: 118, r: 27 },
            { op: "stack", x: 1758, z: 816, h: 168, r: 29 },
            { op: "stack", x: 1810, z: 782, h: 330, r: 34 },
            { op: "stack", x: 1862, z: 748, h: 246, r: 31 },
            { op: "stack", x: 1914, z: 714, h: 196, r: 29 },
            { op: "stack", x: 1222, z: 156, h: 122, r: 66 },
            { op: "stack", x: 330, z: -440, h: 158, r: 58 },
            { op: "stack", x: 460, z: -560, h: 150, r: 60 },
        ],
        rivers: [], falls: [], lakes: [], isletsInLake: [],
        places: [
            { key: "quay", main: true, name: "The Stone Choir", x: 1150, z: -2560, hdg: 104, len: 640, surf: "paved", slope: 0, elev: 8 },
            { key: "lectern", name: "The Lectern", x: 1313, z: 51, hdg: 118, len: 380, surf: "grass", slope: 0, elev: 210 },
            { key: "longsand", name: "The Long Sand", x: 2600, z: 1860, hdg: 40, len: 600, surf: "dirt", slope: 0, elev: 1.7, unmarked: true, hidden: true },
        ],
        wind: { from: 240, spd: 4 },
        solids: [
            { id: "nave1", cell: 4, chain: [[-139, 93, -318, 28.4], [-187, 126, -261, 21], [-235, 136, -204, 17.8], [-284, 126, -145, 21], [-333, 93, -87, 28.4]] },
            { id: "nave2", cell: 4, chain: [[482, 79, 202, 27], [434, 112, 260, 20], [385, 122, 317, 17], [337, 112, 375, 20], [288, 79, 434, 27]] },
            { id: "nave3", cell: 4, chain: [[1110, 81, 729, 27], [1062, 114, 787, 20], [1014, 124, 844, 17], [965, 114, 902, 20], [916, 81, 961, 27]] },
            { id: "nave4", cell: 4, chain: [[1738, 73, 1256, 27], [1690, 106, 1314, 20], [1642, 116, 1371, 17], [1593, 106, 1429, 20], [1544, 73, 1488, 27]] },
            { id: "triplet1", cell: 4, chain: [[-101, -14, 1033, 21], [-98, 30, 1043, 17], [-92, 62, 1066, 14], [-84, 75, 1094, 13], [-77, 62, 1122, 14], [-70, 30, 1145, 17], [-68, -14, 1155, 21]] },
            { id: "triplet2", cell: 4, chain: [[64, -14, 989, 21], [66, 30, 999, 17], [72, 74, 1022, 14], [80, 90, 1050, 13], [88, 74, 1078, 14], [94, 30, 1101, 17], [96, -14, 1111, 21]] },
            { id: "triplet3", cell: 4, chain: [[228, -14, 945, 21], [230, 30, 955, 17], [237, 66, 978, 14], [244, 80, 1006, 13], [252, 66, 1034, 14], [258, 30, 1057, 17], [261, -14, 1067, 21]] },
            { id: "heart1", cell: 4, chain: [[541, 146, 1651, 25], [567, 160, 1673, 20], [590, 165, 1692, 18], [613, 160, 1711, 20], [639, 146, 1733, 25]] },
            { id: "heart2", cell: 4, chain: [[697, 146, 1465, 25], [723, 160, 1487, 20], [746, 165, 1506, 18], [769, 160, 1525, 20], [795, 146, 1547, 25]] },
            { id: "cove", cell: 4, vault: { at: [-800, 1835], hdg: 245, long: 120, span: 64, rise: 40, thick: 24, top: 88 }},
            { id: "bridge", cell: 4, unseen: true, chain: [[365, 157, -463, 0.8], [381, 149.5, -483, 0.8], [396.5, 145.6, -503, 0.8], [412, 145.5, -523, 0.8], [428, 149, -543, 0.8]] },
        ],
        // the notes the wind draws from the stones: where, how high (hz, and quieter the ones that go with it), how far they carry (m)
        tones: [
            { at: [1810, 170, 782], hz: 49, with: [98, 147], hear: 2600, loud: 1 },
            { at: [-240, 110, -200], hz: 98, with: [147], hear: 1300, loud: 0.6 }, { at: [700, 120, 580], hz: 110, with: [165], hear: 1300, loud: 0.6 }, { at: [1640, 100, 1370], hz: 130.67, with: [196], hear: 1300, loud: 0.6 },
            { at: [668, 90, 1599], hz: 73.5, with: [110], hear: 1100, loud: 0.8 }, { at: [80, 60, 1050], hz: 196, with: [294], hear: 800, loud: 0.4 }, { at: [2500, 130, 400], hz: 165.33, with: [247], hear: 1500, loud: 0.5 }, { at: [600, 130, 2500], hz: 87.1, with: [130.67], hear: 1500, loud: 0.5 },
        ],
        mists: [
            { x: 900, z: 800, y: 5, r: 1700, h: 7, n: 70, size: 190, wide: 3, strength: 0.3, kind: 1 }, { x: -1400, z: -1200, y: 60, r: 700, h: 50, n: 20, size: 180, wide: 2.4, strength: 0.3, kind: 1 },
            { x: -1500, z: -900, y: 600, r: 1000, h: 60, n: 30, size: 280, wide: 2.8, strength: 0.15, kind: 3 },
        ],
        woods: { slope: [0.78, 0.52], line: [820, 1120], giants: 0.05, palms: 130, bloom: 0.85, stars: 0.06, glades: [[1222, 156, 60], [330, -440, 34], [460, -560, 34], [-880, 1880, 40], [2600, 1860, 400], [700, -2720, 330, 0.7], [1700, -2350, 300, 0.7]], groves: [[1900, -900, 500, 0.12]] },
        // the hidden things. run: flown through all of its gates one after another, either way, within so many seconds; hours: only
        // between these; the clue to The Blank is in the shrine's case, and is read when all twelve are found
        finds: [
            { id: "nave", name: "The Nave", at: [-235, -204], how: "run", within: 150, coins: 150, gates: [{ at: [-235, -204], hdg: 130, w: 70, y: [2, 95] }, { at: [385, 317], hdg: 130, w: 70, y: [2, 95] }, { at: [1014, 844], hdg: 130, w: 70, y: [2, 95] }, { at: [1642, 1371], hdg: 130, w: 70, y: [2, 95] }], hint: "Fourteen of the pillars stand in two straight rows. Fly between them from one end to the other, under every arch.", text: "End to end, under all four arches. For a moment the engine and the stone were on the same note." },
            { id: "organist", name: "The Organist", at: [1810, 782], how: "near", r: 230, below: 330, coins: 60, hint: "Every pillar in the bay hums. One is louder than the rest, and lower.", text: "Five pipes, the tallest a hundred and ten yards higher than it has any right to be. Everything else is in tune with it." },
            { id: "heart", name: "The Hollow Heart", at: [668, 1599], how: "near", r: 60, below: 140, coins: 130, hint: "South-west of the Nave stands a pillar wider than any other. From above there is a hole in it.", text: "A room with no roof, green water for a floor, and a door on either side." },
            { id: "bridge", name: "The Rope Bridge", at: [396, -503], how: "gate", hdg: 128, w: 46, y: [55, 140], coins: 80, hint: "Near the head of the bay two tops are joined by something too thin to be rock.", text: "Somebody still mends it. The new knots are a different colour." },
            { id: "garden", name: "The Hermit's Garden", at: [1222, 156], how: "near", r: 150, agl: 100, coins: 80, hint: "Under the south rim of the Lectern, half way down, something grows in rows.", text: "Beans, a hut, a chair turned to the sunset. The kettle was warm." },
            { id: "longsand", name: "The Long Sand", at: [2600, 1860], how: "land", place: "longsand", coins: 150, hint: "Out beyond the last pillars there is a white line on the water that does not break.", text: "Six hundred metres of sand and one set of wheel tracks: ours." },
            { id: "triplet", name: "The Triplet", at: [80, 1050], how: "run", within: 25, coins: 120, gates: [{ at: [-84, 1094], hdg: 75, w: 34, y: [2, 58] }, { at: [80, 1050], hdg: 75, w: 34, y: [2, 58] }, { at: [244, 1006], hdg: 75, w: 34, y: [2, 58] }], hint: "West of the Nave three arches stand one behind another. From the right place they are one arch.", text: "One, two, three, and breathe." },
            { id: "shrine", name: "The Fishers' Shrine", at: [-868, 1866], how: "near", r: 170, below: 80, coins: 90, hint: "The boats that never came home are remembered somewhere on the south arm's inner shore, out of the rain.", text: "Glass floats, a lamp somebody fills, and a long flat case with a brass lock. It isn't locked." },
            { id: "well", name: "The Well", at: [1750, -1250], how: "near", r: 340, agl: 330, hours: [17.3, 19.4], coins: 90, hint: "At dusk the swifts all go to one place in the northern arm, and then they are gone.", text: "They came down the sky like smoke going the wrong way, thousands of them, and the ground swallowed every one." },
            { id: "junk", name: "The Ship Under the Glass", at: [963, 1650], how: "near", r: 75, agl: 260, hours: [11, 13.2], coins: 110, hint: "Off the hollow pillar, at noon, when the sun goes straight down into the water, look straight down after it.", text: "Every rib of her, and her mast beside her, as if she had only lain down." },
            { id: "embers", name: "The Water That Burns", at: [820, 60], how: "near", r: 360, below: 150, night: true, coins: 100, hint: "The fishermen will not row between the Lectern and the Nave after dark. They say the water looks back.", text: "Blue fire, wherever the wind of our wings touched the sea." },
            { id: "stair", name: "The Drowned Stair", at: [540, 690], how: "near", r: 130, below: 110, coins: 90, hint: "Look at the feet of the Nave's tallest pillar. Somebody has cut steps there.", text: "The steps are worn in the middle. They don't begin at the water. They come up out of it." },
        ],
        complete: { coins: 800, text: "All twelve. The case in the shrine holds one chart. It has every island on it that we know, and just to the north of this one a white space, with two words: 'No soundings.' On the back, in another hand: 'Go round to the sunrise side. At first light the cloud lifts off the river.'" },
        props: [
            // the village by the quay, its boats and the houses on the beach
            { model: "house_tin_cottage", at: [905, -2692], hdg: 190, s: 1 }, { model: "house_tin_cottage_b", at: [940, -2686], hdg: 175, s: 1 }, { model: "shop", at: [982, -2670], hdg: 186, s: 1 }, { model: "house_tin_cottage", at: [1024, -2662], hdg: 200, s: 1 }, { model: "house_tin_cottage_b", at: [866, -2704], hdg: 160, s: 1 }, { model: "chapel", at: [1072, -2668], hdg: 192, s: 1 },
            { model: "house_stilt", at: [1478, -2726], hdg: 80, s: 1 }, { model: "house_stilt", at: [1492, -2698], hdg: 95, s: 1 }, { model: "house_stilt", at: [1510, -2662], hdg: 88, s: 1 }, { model: "house_stilt", at: [1542, -2634], hdg: 70, s: 1 }, { model: "jetty", at: [1532, -2684], y: 0, sea: true, hdg: 75, s: 1 }, { model: "net_rack", at: [1500, -2680], hdg: 20, s: 1 },
            { model: "canoe_outrigger", at: [1522, -2712], hdg: 100, s: 1 }, { model: "canoe_outrigger", at: [1520, -2654], hdg: 60, s: 1 }, { model: "fishing_boat", at: [1622, -2700], y: 0, sea: true, hdg: 30, s: 1 }, { model: "fishing_boat", at: [1660, -2790], y: 0, sea: true, hdg: 200, s: 1 }, { model: "drums_cluster", at: [1120, -2652], hdg: 10, s: 1 },
            { model: "canoe_outrigger", at: [1130, 520], y: 0, sea: true, hdg: 130, s: 1 }, { model: "canoe_outrigger", at: [1330, 1330], y: 0, sea: true, hdg: 310, s: 1 },
            // the hermit's hut
            { model: "house_log_cabin", at: [1236, 142], hdg: 235, s: 0.8 }, { pack: "firewood_stack", at: [1246, 152], hdg: 60, s: 1.1 }, { pack: "campfire_ring", at: [1226, 154], hdg: 0, s: 1 }, { pack: "picnic_table", at: [1212, 150], hdg: 240, s: 0.9 }, { pack: "jerry_can", at: [1243, 134], hdg: 30 },
            { pack: "rowboat", at: [-884, 1868], hdg: 65, s: 1.1 }, { pack: "rowboat", at: [-890, 1890], hdg: 80, s: 1.1 }, { pack: "crate_wood", at: [-900, 1886], hdg: 20 },
        ],
        // garden: beds in rows; shrine: a stone house for a lamp, glass floats round it, and a long case; junk: a ship's ribs on the sea bed;
        // bridge: planks on two ropes, hanging `sag` m; stair: steps cut along a path [x, y, z], `wide` m across
        relics: [
            { what: "bridge", from: [365, 157.6, -463], to: [428, 149.6, -543], sag: 8, wide: 2.2 },
            { what: "garden", at: [1206, 174], hdg: 205, rows: 7, long: 26, apart: 3.2 },
            { what: "shrine", at: [-906, 1876], hdg: 65 },
            { what: "junk", at: [963, 1650], hdg: 6, long: 27, wide: 7.5 },
            { what: "stair", path: [[1268, 210, 98], [1263.6, 206, 106.6], [1255.7, 200.6, 102.2], [1246.9, 195.2, 99.6], [1237.4, 189.8, 97.7], [1229.8, 184.4, 92.8], [1221.7, 179, 88.3], [1210.2, 173.6, 86.6], [1213.6, 168.2, 87.4], [1222.7, 162.8, 91], [1229.1, 157.4, 97.5], [1233.1, 152, 107.3], [1242.6, 146.6, 108.9], [1252.1, 141.2, 110], [1254.5, 135.8, 112.2], [1245.1, 130.4, 110.8], [1233.1, 125, 113.2], [1224.2, 120, 110.3]], wide: 2.6 },
            { what: "stair", path: [[619.8, 96, 770.4], [610.4, 92.2, 770.3], [601.8, 88.4, 773.5], [592.8, 84.7, 775], [584.3, 80.9, 770], [576, 77.1, 765.2], [566.5, 73.3, 765.3], [557.5, 69.5, 763.5], [551.8, 65.8, 755.7], [548, 62, 745.7], [541.5, 58.2, 739.5], [534.2, 54.4, 733.7], [535.1, 50.6, 722.9], [533.5, 46.9, 713.7], [529.5, 43.1, 705.4], [525.8, 39.3, 696.8], [525, 35.5, 687.9], [530.3, 31.7, 679.6], [535.6, 28, 671.6], [536.6, 24.2, 662.3], [541.9, 20.4, 655], [547.8, 16.6, 648.2], [555.1, 12.8, 642.9], [564.3, 9.1, 640.6], [572.9, 5.3, 637.6], [580.2, 1.5, 630], [583, -4, 618], [586, -9, 606]], wide: 3 },
        ],
        // sea: lights in the water, that brighten round a low aircraft
        glow: [{ x: 820, z: 60, r: 420, n: 420, sea: true }],
        // where the seabirds sit: [x, z, the pillar's top (m), its radius]: white at the top and streaked, seen from far
        guano: [[-139, -318, 166, 62], [-342, -95, 191, 70], [175, -55, 199, 66], [-8, 185, 227, 72], [482, 202, 145, 58], [279, 426, 185, 64], [788, 459, 243, 74], [605, 700, 258, 78], [1110, 729, 170, 64], [907, 953, 145, 60], [1424, 993, 216, 68], [1241, 1233, 237, 72], [1738, 1256, 136, 58], [1535, 1480, 165, 62]],
        life: [
            // the swifts: over the bay by day; at dusk all of them over the Well, and down
            { model: "songbird", n: 140, at: [900, 800], r: 1100, y: [90, 330], abs: true, move: "circle", ring: [30, 160], speed: 19, stir: 260, size: 3.4, tint: "#2c2a2e", hours: [5.5, 17.3] },
            { model: "songbird", n: 900, at: [1750, -1250], r: 46, y: [30, 330], abs: true, move: "circle", ring: [12, 130], speed: 17, stir: 200, size: 5.5, tint: "#242226", hours: [17.3, 19.4] },
            { model: "tropicbird", n: 60, at: [700, 600], r: 900, y: [70, 260], abs: true, move: "circle", ring: [30, 120], speed: 12, stir: 300, size: 1.7 }, { model: "tropicbird", n: 26, at: [1810, 782], r: 60, y: [90, 350], abs: true, move: "circle", ring: [45, 130], speed: 12, stir: 260, size: 1.7 },
            { model: "gull_flying", n: 40, at: [1560, -2700], r: 200, y: [12, 80], abs: true, move: "circle", ring: [20, 80], speed: 10, stir: 300, size: 1.4 }, { model: "gull_flying", n: 30, at: [2600, 1870], r: 300, y: [10, 70], abs: true, move: "circle", ring: [20, 80], speed: 10, stir: 300, size: 1.4 },
            { model: "monkey_sitting", n: 26, at: [1300, 60], r: 190, move: "stand", where: "open", size: 4.2, tint: "#d9822b" }, { model: "monkey_sitting", n: 12, at: [330, -440], r: 44, move: "stand", where: "open", size: 4.2, tint: "#d9822b" }, { model: "monkey_sitting", n: 12, at: [462, -566], r: 44, move: "stand", where: "open", size: 4.2, tint: "#d9822b" }, { model: "monkey_sitting", n: 10, at: [1212, 160], r: 40, move: "stand", where: "open", size: 4.2, tint: "#d9822b" },
            // (troops on the sand at the feet of the Nave's pillars, where the run between them goes by)
            { model: "monkey_sitting", n: 12, at: [-139, -318], r: 110, move: "stand", where: "beach", size: 4.2, tint: "#d9822b" }, { model: "monkey_sitting", n: 12, at: [175, -55], r: 110, move: "stand", where: "beach", size: 4.2, tint: "#d9822b" }, { model: "monkey_sitting", n: 12, at: [788, 459], r: 120, move: "stand", where: "beach", size: 4.2, tint: "#d9822b" }, { model: "monkey_sitting", n: 12, at: [1241, 1233], r: 120, move: "stand", where: "beach", size: 4.2, tint: "#d9822b" },
            // (the seabirds of the pillars: thousands, on the tops and ledges until somebody comes by, then all up at once)
            { model: "seabird", n: 420, nLow: 140, at: [-139, -318], r: 46, move: "flush", roost: [0.2, 2], y: [-22, 22], ring: [18, 62], speed: 17, wake: 380, stay: 26, size: 3, over: [-249, 106, -187], peel: 6 }, { model: "seabird", n: 420, nLow: 140, at: [-342, -95], r: 46, move: "flush", roost: [0.2, 2], y: [-22, 22], ring: [18, 62], speed: 17, wake: 380, stay: 26, size: 3, over: [-229, 110, -229], peel: 6 }, { model: "seabird", n: 420, nLow: 140, at: [175, -55], r: 46, move: "flush", roost: [0.2, 2], y: [-22, 22], ring: [18, 62], speed: 17, wake: 380, stay: 26, size: 3, over: [65, 110, 77], peel: 6 }, { model: "seabird", n: 420, nLow: 140, at: [-8, 185], r: 46, move: "flush", roost: [0.2, 2], y: [-22, 22], ring: [18, 62], speed: 17, wake: 380, stay: 26, size: 3, over: [104, 110, 51], peel: 6 }, { model: "seabird", n: 420, nLow: 140, at: [482, 202], r: 46, move: "flush", roost: [0.2, 2], y: [-22, 22], ring: [18, 62], speed: 17, wake: 380, stay: 26, size: 3, over: [371, 85, 334], peel: 6 }, { model: "seabird", n: 420, nLow: 140, at: [279, 426], r: 46, move: "flush", roost: [0.2, 2], y: [-22, 22], ring: [18, 62], speed: 17, wake: 380, stay: 26, size: 3, over: [392, 110, 292], peel: 6 }, { model: "seabird", n: 420, nLow: 140, at: [788, 459], r: 46, move: "flush", roost: [0.2, 2], y: [-22, 22], ring: [18, 62], speed: 17, wake: 380, stay: 26, size: 3, over: [677, 110, 591], peel: 6 }, { model: "seabird", n: 420, nLow: 140, at: [605, 700], r: 46, move: "flush", roost: [0.2, 2], y: [-22, 22], ring: [18, 62], speed: 17, wake: 380, stay: 26, size: 3, over: [718, 110, 566], peel: 6 }, { model: "seabird", n: 420, nLow: 140, at: [1110, 729], r: 46, move: "flush", roost: [0.2, 2], y: [-22, 22], ring: [18, 62], speed: 17, wake: 380, stay: 26, size: 3, over: [999, 110, 861], peel: 6 }, { model: "seabird", n: 420, nLow: 140, at: [907, 953], r: 46, move: "flush", roost: [0.2, 2], y: [-22, 22], ring: [18, 62], speed: 17, wake: 380, stay: 26, size: 3, over: [1020, 85, 819], peel: 6 }, { model: "seabird", n: 420, nLow: 140, at: [1424, 993], r: 46, move: "flush", roost: [0.2, 2], y: [-22, 22], ring: [18, 62], speed: 17, wake: 380, stay: 26, size: 3, over: [1314, 110, 1125], peel: 6 }, { model: "seabird", n: 420, nLow: 140, at: [1241, 1233], r: 46, move: "flush", roost: [0.2, 2], y: [-22, 22], ring: [18, 62], speed: 17, wake: 380, stay: 26, size: 3, over: [1353, 110, 1099], peel: 6 }, { model: "seabird", n: 420, nLow: 140, at: [1738, 1256], r: 46, move: "flush", roost: [0.2, 2], y: [-22, 22], ring: [18, 62], speed: 17, wake: 380, stay: 26, size: 3, over: [1627, 76, 1388], peel: 6 }, { model: "seabird", n: 420, nLow: 140, at: [1535, 1480], r: 46, move: "flush", roost: [0.2, 2], y: [-22, 22], ring: [18, 62], speed: 17, wake: 380, stay: 26, size: 3, over: [1648, 105, 1346], peel: 6 },
            // schools go round together
            { model: "dolphin", n: 16, at: [380, 1150], r: 1, move: "leap", sea: -5, ring: [60, 72], speed: 8, size: 2.6 }, { model: "dolphin", n: 12, at: [1900, 1700], r: 1, move: "leap", sea: -5, ring: [70, 82], speed: 7.5, size: 2.6 },
            { model: "dolphin", n: 10, at: [90, 100], r: 1, move: "leap", sea: -5, ring: [36, 46], speed: 7, size: 2.6 }, { model: "dolphin", n: 10, at: [520, 500], r: 1, move: "leap", sea: -5, ring: [40, 52], speed: 7.5, size: 2.6 }, { model: "dolphin", n: 10, at: [1010, 870], r: 1, move: "leap", sea: -5, ring: [40, 52], speed: 7, size: 2.6 },
            { model: "turtle_swimming", n: 14, at: [2560, 1900], r: 330, move: "swim", sea: -1.3, floor: -3, ring: [2, 5], speed: 0.5, size: 2.4 }, { model: "turtle_swimming", n: 8, at: [960, 1640], r: 160, move: "swim", sea: -1.3, floor: -3, ring: [2, 5], speed: 0.5, size: 2.4 },
            { model: "crab", n: 30, at: [2600, 1870], r: 280, move: "crawl", where: "beach", size: 1.4 }, { model: "butterfly_a", n: 40, at: [1210, 170], r: 34, y: [0.4, 2.5], move: "flutter", size: 1.6 },
        ],
    },
    emberhorn,
    lanternwell,
    stillwater,
    palesand,
    skyglass,
    hacklestone,
    winterhark,
    highshade,
];

// What each graphics tier may spend on an authored island (world/epicland.js; distances in metres):
//   far         beyond this from its shore the island is one mesh of farCells × farCells
//   cells       a ground tile's cells along an edge; split: a tile splits nearer than split × its size × (1 + distance / ease)
//   leaf        the finest tile (m across); relief, light: the pictures' sizes (texels)
//   trees       the plants' reach: impostors to `imp`, thinning from `full` on down to `thin` of them; models within `mesh`
//               of the camera (with world/flora.js), `density` of the plants
//   workers     Web Workers making its pieces; perFrame: how many are put into the scene a frame
//   mirror      steps the lakes' reflections of the mountains are looked for in (0: only the sky)
//   mist, sheets  share of the mist cards; layers of falling water
export const TIERS = {
    high: { far: 7000, farCells: 256, cells: 64, split: 0.72, ease: 5500, leaf: 352, relief: 1024, light: 384, trees: { imp: 5200, full: 700, thin: 0.42, mesh: 230, density: 1 }, workers: 3, perFrame: 3, mirror: 20, mist: 1, sheets: 3, triplanar: true },
    balanced: { far: 5000, farCells: 128, cells: 64, split: 0.5, ease: 7000, leaf: 352, relief: 512, light: 192, trees: { imp: 2400, full: 350, thin: 0.4, mesh: 110, density: 0.6 }, workers: 2, perFrame: 1, mirror: 7, mist: 0.5, sheets: 2, triplanar: false },
};

// Emberhorn, the volcano: one island of the list in ../epic.js, whose header says what every field is.
export default {
    key: "emberhorn", name: "Emberhorn", n: 930, type: "volcanic", look: "basin", whole: true,
    // the sea's floor off its black beaches (data/reef.js FLOOR: sand, wet, patch)
    seabed: { sand: [0.075, 0.07, 0.068], wet: [0.035, 0.033, 0.032], patch: [0.045, 0.042, 0.036] },
    // (young rock: little turf, much bare stone and loose cinder)
    land: { turf: 0.95, craggy: 0.45, sheer: 1.15, soft: 0.7, knolls: 0.1, scree: 2.5, open: 0.35, face: 0.95 },
    blurb: "a black cone with its own cloud, and a red light under it at night",
    at: [9000, -23500], R: 5400, top: 1490, seed: 5407,
    relief: [
        { op: "coast", cap: 30, ring: [[0, 4250, 120], [18, 3900, 170], [40, 3650, 230], [58, 3900, 140], [72, 4400, 60], [85, 4250, 60], [98, 3800, 90], [115, 4400, 14], [128, 4450, 8], [142, 3900, 50], [158, 3700, 90], [171, 4100, 10], [184, 4600, 0], [196, 4250, 4], [208, 3820, 0], [222, 3740, 0], [234, 3800, 0], [246, 4300, 8], [256, 4550, 14], [268, 4100, 60], [282, 3780, 110], [296, 3400, 0], [308, 3900, 150], [322, 4250, 60], [340, 3850, 150]] },
        // the horn: the rim highest in the north-east, broken down to the lava in the south
        { op: "cone", x: 0, z: 0, floor: 1100, inner: 165,
            ring: [[0, 335, 1400], [22, 345, 1470], [45, 350, 1512], [66, 340, 1465], [88, 345, 1480], [110, 335, 1375], [132, 325, 1310], [150, 320, 1240], [164, 310, 1128], [176, 305, 1096], [192, 305, 1094], [204, 315, 1150], [220, 325, 1290], [238, 335, 1375], [258, 340, 1340], [280, 335, 1410], [305, 345, 1370], [330, 335, 1435]] },
        { op: "flutes", x: 0, z: 0, n: 31, amp: 170, fine: 52 },
        { op: "rough", scale: 420, amp: 46 },
        // the two daughters: old side cones, the greater with the steam vent in its bowl
        { op: "cinder", x: -1870, z: -700, top: 720, mouth: 105, deep: 52, slope: 0.62 },
        { op: "cinder", x: 2150, z: -960, top: 540, mouth: 82, deep: 44, slope: 0.6 },
        { op: "bands", step: 60, k: 0.22, above: 160 },
        // tongues of old lava, down to the capes
        { op: "flow", path: [[-1350, 560, 12, 60], [-2100, 830, 15, 120], [-2900, 940, 15, 190], [-3700, 1050, 13, 300], [-4350, 1150, 10, 360]] },
        { op: "flow", path: [[1250, 420, 12, 60], [2050, 900, 15, 110], [2900, 1420, 15, 190], [3650, 1950, 13, 330], [4050, 2150, 9, 360]] },
        { op: "flow", path: [[330, 1500, 10, 60], [520, 2300, 14, 130], [430, 3200, 14, 210], [250, 4050, 10, 300]] },
        { op: "flow", path: [[-300, -1500, 10, 60], [-250, -2500, 14, 130], [120, -3500, 13, 230], [250, -4000, 9, 260]] },
        // the crack that glows, out of the eastern flank
        { op: "flow", path: [[1080, -40, -8, 5], [1290, 10, -22, 13], [1500, -20, -26, 15], [1700, 40, -22, 12], [1900, 20, -8, 5]] },
        { op: "rough", scale: 120, amp: 13 },
        // the eastern head with the tunnel through it
        { op: "fin", path: [[3420, -1330, 118, 150], [3900, -1300, 112, 130], [4330, -1230, 78, 95]] },
        { op: "cut", path: [[3755, -2250, -12, 80], [3850, -1650, 4, 30], [3960, -950, 4, 30], [4035, -480, 0, 50], [4115, 30, -8, 80], [4180, 440, -14, 100]], wall: 9 },
        // the way in to the observatory's strip, a notch through the ribs of the cone
        { op: "cut", path: [[-590, 998, 626, 42], [-1100, 782, 596, 70], [-1700, 527, 400, 110]], wall: 1 },
        // a shelf for the round spring, open to the south-west
        { op: "cut", path: [[-2085, 1185, 153, 74], [-2150, 1250, 152, 74], [-2230, 1350, 151, 60]], wall: 0.8 },
        // a saddle over the gully between the observatory's yard and the lookout
        { op: "plate", x: -245, z: 1110, r: 9, ease: 58, h: 651 }, { op: "plate", x: -222, z: 1114, r: 9, ease: 58, h: 649 }, { op: "plate", x: -200, z: 1119, r: 9, ease: 58, h: 647 }, { op: "plate", x: -178, z: 1123, r: 9, ease: 58, h: 643 }, { op: "plate", x: -158, z: 1127, r: 9, ease: 58, h: 639 },
        // the observatory's shoulder, and the green cove
        { op: "stack", x: -3320, z: -2140, r: 40, h: 52 }, { op: "stack", x: -3420, z: -1960, r: 26, h: 34 },
        { op: "stack", x: 2850, z: -3080, r: 52, h: 96 }, { op: "stack", x: 2650, z: -3260, r: 30, h: 60 },
    ],
    rivers: [
        // (lava: true: molten rock, no water: src/data has it as a river because it cuts its valley as one)
        { id: "lava", name: "the Red Road", lava: true, depth: 3, wall: 1.05, bank: 12, path: [[-10, 120, 1085, 36], [-12, 235, 1084, 32], [-16, 340, 1076, 26], [-22, 440, 1018, 22], [-30, 560, 916, 20], [-20, 720, 800, 20], [20, 920, 646, 22], [10, 1150, 470, 24], [-60, 1400, 384, 26], [-140, 1700, 318, 26], [-120, 2050, 232, 28], [-170, 2450, 128, 30], [-290, 2850, 92, 32], [-310, 3300, 72, 34], [-380, 3750, 38, 40], [-400, 4200, 10, 54], [-420, 4520, 1.4, 74], [-425, 4640, 0.4, 84]] },
        { id: "hot", name: "the Warm Water", hot: true, depth: 1.8, wall: 0.8, bank: 11, path: [[-2174, 1279, 149.4, 4], [-2176, 1312, 143, 3], [-2201, 1337, 138, 3.4], [-2195, 1371, 132.5, 3], [-2224, 1397, 127, 3.8], [-2264, 1403, 121, 3.6], [-2300, 1420, 116, 4.5], [-2345, 1510, 100, 7], [-2310, 1610, 92, 8], [-2390, 1690, 82, 8], [-2510, 1690, 75, 9], [-2570, 1780, 60, 8], [-2660, 1830, 48, 9], [-2680, 1930, 34, 10], [-2790, 1985, 18, 12], [-2900, 1990, 9, 13], [-2960, 2090, 4, 16], [-3060, 2190, 0.7, 24], [-3180, 2265, 0.2, 40]] },
    ],
    falls: [],
    lakes: [
        { id: "fire", name: "the Hearth", lava: true, x: 0, z: 0, level: 1085, depth: 3, ring: [[0, 138], [22, 160], [45, 168], [66, 141], [86, 137], [105, 166], [126, 152], [146, 172], [170, 147], [196, 165], [214, 136], [238, 142], [262, 126], [286, 170], [306, 160], [332, 139]] },
        { id: "spring", name: "the Warm Water's spring", x: -2150, z: 1250, level: 150, depth: 9, hot: true, rings: true, ring: [[0, 46], [35, 52], [72, 40], [112, 49], [146, 39], [185, 46], [222, 56], [258, 41], [300, 50], [334, 40]] },
    ], isletsInLake: [],
    places: [
        { key: "cinder", main: true, name: "Emberhorn", x: -2398, z: 2758, hdg: 131, len: 520, surf: "dirt", slope: 0, elev: 4 },
        { key: "watch", name: "The Watch", x: -449, z: 1058, hdg: 113, len: 340, surf: "gravel", slope: 0.07, elev: 640, oneWay: 1, R: 260 },
    ],
    wind: { from: 235, spd: 4.2 },
    solids: [
        // the Ember Door's roof: a tunnel the lava left, open at both ends
        { id: "door", cell: 4, vault: { at: [3905, -1300], hdg: 171, long: 210, span: 58, rise: 50, thick: 26, top: 90 } },
    ],
    // steam: where the Red Road meets the sea, over the vent and the warm water; and a little cloud on the shoulders
    mists: [
        // (the sea boils along the lava's foot: thick low banks of it, and a tall head over them)
        { x: -425, z: 4668, y: 8, r: 80, h: 6, n: 26, size: 46, wide: 1.3, strength: 0.7, kind: 2, glow: true },
        { x: -430, z: 4700, y: 34, r: 130, h: 34, n: 20, size: 105, wide: 1.1, strength: 0.6, kind: 2, glow: true },
        { x: -1870, z: -700, y: 790, r: 46, h: 30, n: 9, size: 70, wide: 1, strength: 0.42, kind: 2 },
        // (the vents round the lip breathe)
        { x: -330, z: 90, y: 1378, r: 16, h: 6, n: 8, size: 38, wide: 0.8, strength: 0.5, kind: 2 },
        { x: -215, z: -300, y: 1470, r: 18, h: 6, n: 9, size: 44, wide: 0.8, strength: 0.5, kind: 2 },
        { x: 390, z: 40, y: 1460, r: 16, h: 6, n: 8, size: 38, wide: 0.8, strength: 0.45, kind: 2 },
        { x: -440, z: -250, y: 1240, r: 20, h: 6, n: 9, size: 46, wide: 0.8, strength: 0.5, kind: 2 },
        { x: -2150, z: 1262, y: 186, r: 34, h: 5, n: 8, size: 30, wide: 1.2, strength: 0.4, kind: 2 },
        // (low wisps off the pool itself)
        { x: -2150, z: 1250, y: 153, r: 32, h: 2, n: 16, size: 17, wide: 1.5, strength: 0.34, kind: 2 },
        { x: -2760, z: 1920, y: 62, r: 210, h: 40, n: 12, size: 42, wide: 1.4, strength: 0.28, kind: 2 },
        { x: 900, z: -1900, y: 640, r: 900, h: 70, n: 14, size: 280, wide: 2.8, strength: 0.17, kind: 3 },
    ],
    // the fire. vent: at [x, z], within r m warm steam rises up m/s, over `rise` m; lava: the air over it rises up m/s over a river and
    // lake m/s over the crater, to `out` m beside it and `top` m over it; plume: from [x, y, z], `rise` m high and leaning `lean` m
    // downwind a metre, r [at its foot, at its top] m wide; ash: in it the engine loses up to `cost` of its power, `in` seconds to
    // get there and `out` to have it all back
    fire: {
        vent: { at: [-1870, -700], r: 320, up: 34, rise: 460 }, lava: { up: 2.4, lake: 4.5, out: 170, top: 380 },
        plume: { from: [0, 1120, 0], rise: 4300, lean: 1.75, r: [170, 1500] }, ash: { cost: 0.4, in: 7, out: 5 },
    },
    woods: { slope: [0.8, 0.6], line: [300, 540], giants: 0.05, palms: 90, glades: [[-3056, -1490, 130], [3000, 1480, 90], [-2150, 1262, 60], [-1500, 3480, 120], [-1555, 3620, 90],
        // the way through the Ember Door
        [3850, -1650, 100], [3864, -1562, 100], [3878, -1475, 100], [3891, -1388, 100], [3905, -1300, 100], [3919, -1212, 100], [3932, -1125, 100], [3946, -1038, 100], [3960, -950, 100], [3975, -856, 100], [3990, -762, 100], [4005, -668, 100], [4020, -574, 100]], groves: [] },
    finds: [
        { id: "hearth", name: "The Hearth", at: [0, 0], how: "near", r: 330, agl: 420, coins: 80, hint: "The cloud over Emberhorn is red underneath. Something up there is still lit.", text: "A lake of it, turning over in its sleep. The plates are as big as airfields and they never stop." },
        { id: "door", name: "The Ember Door", at: [3905, -1300], how: "gate", hdg: 171, w: 27, y: [5, 54], coins: 150, hint: "Under the east head there is a hole with daylight in it. Lava went through it first.", text: "In one side of the headland and out at the other. The walls are ribbed like a throat, and quite cold." },
        { id: "bell", name: "The Drowned Chapel", at: [3000, 1480], how: "near", r: 210, agl: 130, coins: 90, hint: "Somewhere on the south-east tongue of old lava a bell rings when the wind is strong.", text: "The rock came up to the bell and stopped. The door is nine metres down. The people had a week's warning, and took the candlesticks." },
        { id: "olive", name: "Olive Cove", at: [-3045, -1485], how: "near", r: 260, agl: 160, coins: 60, hint: "Every beach here is black but one. Look on the side where the sun goes down.", text: "Green sand. It is one mineral, sorted by the waves for ten thousand years. It gets into the shoes like any other." },
        { id: "warm", name: "The Warm Water", at: [-2500, 1680], how: "near", r: 230, agl: 160, coins: 50, hint: "One stream on the south-west side smokes, and nothing is burning.", text: "Too hot to stand in at the top, just right at the bend, cold by the sea. Somebody has built a small stone seat at the bend." },
        { id: "crack", name: "The Seam", at: [1500, 0], how: "near", r: 320, agl: 300, night: true, coins: 100, hint: "By day the east flank has a crack in it like any other. Come back when it is dark.", text: "Eight hundred metres of red thread. The mountain is not quite sewn up." },
        { id: "freighter", name: "The Ostrevanne", at: [-1525, 3620], how: "near", r: 260, agl: 150, coins: 70, hint: "A ship came in to see why the sky was red. She is still there, along the shore from Cinder Beach.", text: "The anchor is out, and forty metres of sand have come in round it. Her log ends: 'Aground. Everyone well. Very good view.'" },
        { id: "notes", name: "The Observatory's Notes", at: [-330, 1033], how: "near", r: 170, agl: 70, coins: 90, hint: "Somebody watches the mountain from a shelf above the lava, and somebody flies in their tea.", text: "Forty years of one line a day. Most of them say 'Awake.' The last one says 'Awake. So am I. Gone down for the winter; kettle is behind the seismograph.'" },
        { id: "vent", name: "The Lift", at: [-1870, -700], how: "near", r: 130, agl: 330, coins: 80, hint: "The western daughter is out, but her chimney still draws. Cross the top of it with the wings level.", text: "Two hundred metres for nothing. The birds have known for years, and queue." },
    ],
    complete: { coins: 700, text: "All nine. On the last leaf of the observatory's notes there is a tide table for somewhere else: a long, narrow water, far to the east, where 'the wind has the last word'." },
    props: [],
    haunts: { blackrocks: { at: [-1984, 3178], r: 20, do: "rest" } }, trails: [],
    herds: [{ species: "iguana_shore", n: 7, haunts: ["blackrocks"], stay: true }],
    perches: [{ id: "searock", at: [-1990, 3186], hd: 0.3 }, { id: "searock", at: [-1978, 3189], hd: 1.9 }, { id: "searock", at: [-1998, 3175], hd: 1.7 }],
    // ground trodden bare: the observatory's yard, the lookout over the lava, the landing on the green sand
    bare: [[-2530, 2860, 190], [-2400, 2760, 230], [-2260, 2650, 190], [-330, 1033, 22], [-158, 1127, 11], [3880, -1458, 46], [3885, -1426, 46], [3890, -1395, 46], [3895, -1363, 46], [3900, -1332, 46], [3905, -1300, 46], [3910, -1268, 46], [3915, -1237, 46], [3920, -1205, 46], [3925, -1174, 46], [3930, -1142, 46], [-318, 1050, 4], [-314, 1055, 4], [-311, 1061, 4], [-307, 1066, 4], [-303, 1071, 4], [-300, 1077, 4], [-296, 1082, 4], [-290, 1087, 4], [-285, 1092, 4], [-279, 1097, 4], [-273, 1102, 4], [-268, 1107, 4], [-261, 1108, 4], [-254, 1109, 4], [-246, 1110, 4], [-238, 1111, 4], [-230, 1113, 4], [-222, 1114, 4], [-214, 1116, 4], [-206, 1118, 4], [-198, 1119, 4], [-190, 1121, 4], [-182, 1122, 4], [-174, 1124, 4], [-166, 1126, 4]],
    life: [
        { model: "gull_flying", n: 160, at: [1500, -3760], r: 330, y: [20, 170], abs: true, move: "circle", ring: [25, 120], speed: 11, stir: 420, size: 2.6, tint: "#f4f4f0" },
        { model: "gull_flying", n: 60, at: [4150, -1300], r: 220, y: [60, 190], abs: true, move: "circle", ring: [25, 90], speed: 10, stir: 320, size: 1.6 },
        { model: "gull_flying", n: 40, at: [-3700, -1500], r: 260, y: [20, 120], abs: true, move: "circle", ring: [20, 80], speed: 10, stir: 320, size: 1.6 },
        { model: "gull_flying", n: 24, at: [-2050, 3260], r: 240, y: [12, 50], abs: true, move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 1.3 },
        { model: "eagle_soaring", n: 4, at: [-1870, -700], r: 120, y: [780, 1000], abs: true, move: "circle", ring: [60, 120], speed: 12, size: 1.7 },
        { model: "crab", n: 20, at: [-2250, 2990], r: 130, move: "crawl", where: "beach", size: 1.4 },
    ],
};

// Highshade: a dry table of pale stone, cut by a gorge from the sea almost to its middle, with hundreds of trees like open umbrellas on top. One
// island of the list in ../epic.js, whose header says what every field is.
export const VERSION = 1;
export default {
    key: "highshade", name: "Highshade", n: 970, type: "tropical", look: "basin", whole: true,
    // (the colour of its shallows)
    water: [0.1, 0.4, 0.47],
    // (thin soil: stone through the turf nearly everywhere it leans, loose stone under every wall)
    land: { hill: 760, turf: 0.5, craggy: 0.36, sheer: 1.0, soft: 0.6, knolls: 0.02, scree: 2.3, open: 0.2, face: 0.9 },
    blurb: "a dry table of white stone where the trees keep their umbrellas up",
    at: [-34000, 500], R: 5200, top: 392, seed: 6421,
    relief: [
        { op: "coast", cap: 20, ring: [[0, 3900, 60], [16, 3720, 90], [32, 3950, 50], [50, 4180, 20], [66, 3950, 40], [82, 3700, 80], [98, 3880, 50], [116, 4250, 10], [132, 4380, 0], [146, 4260, 0], [160, 4050, 20], [176, 4180, 10], [192, 4420, 0], [208, 4600, 0], [226, 4640, 0], [244, 4520, 0], [258, 4250, 0], [272, 3850, 40], [288, 3620, 90], [304, 3760, 70], [322, 4020, 20], [340, 4080, 30]] },
        // the table: its walls near the sea in the north and the west, far back over the white beach in the south-west
        { op: "table", x: 0, z: 0, wall: 2.3, ring: [[0, 3480, 256], [16, 3350, 258], [32, 3420, 256], [50, 3640, 252], [66, 3520, 256], [82, 3060, 258], [98, 3180, 256], [116, 3520, 252], [132, 3260, 250], [146, 2900, 252], [160, 3300, 254], [176, 3340, 256], [192, 2900, 254], [208, 2560, 252], [226, 2780, 252], [244, 3080, 255], [258, 3060, 258], [272, 3420, 260], [288, 3280, 260], [304, 2980, 260], [322, 3400, 258], [340, 3560, 256]] },
        // a second, lower step on its north half, and one flat-topped hill that is seen first
        { op: "table", x: -350, z: -1500, wall: 0.55, ring: [[0, 1050, 308], [35, 1250, 310], [70, 2050, 306], [95, 2350, 304], [120, 1250, 306], [150, 700, 308], [180, 560, 310], [215, 760, 308], [250, 1500, 306], [275, 1950, 304], [300, 1500, 306], [330, 1150, 308]] },
        { op: "table", x: 1150, z: -1420, wall: 1.9, ring: [[0, 330, 368], [45, 440, 370], [90, 350, 368], [135, 260, 368], [180, 340, 368], [225, 460, 370], [270, 390, 370], [315, 300, 368]] },
        { op: "rolls", scale: 560, amp: 34 },
        { op: "wadis", size: 1050, w: 26, wall: 2.1, floor: 24, near: 700, far: 2300 },
        { op: "rough", scale: 150, amp: 9 },
        { op: "bands", step: 44, k: 0.6, above: 40 },
        // the Long Cut: from the south-east shore to the middle of the island, and out over the top at its head
        { op: "gorge", step: 58, wall: 1.9, path: [[3700, 3350, -8, 190], [3300, 3050, -2.2, 230], [3000, 2820, 1.5, 210], [2450, 2560, 2, 140], [2050, 2080, 3, 110], [1700, 2150, 3.6, 100], [1380, 1960, 4, 95], [980, 1420, 5, 80], [1190, 1130, 6, 75], [1060, 820, 7, 85], [760, 640, 8, 75], [560, 380, 9, 125], [250, 520, 10, 75], [20, 420, 11, 75], [-90, 120, 11, 80], [-420, 60, 12, 85], [-520, -260, 12, 75], [-340, -540, 13, 75], [-500, -830, 13, 90], [-800, -900, 14, 190], [-1180, -830, 60, 85], [-1600, -930, 150, 62], [-2050, -1060, 240, 62], [-2500, -1100, 310, 90]] },
        // the side gorge, too narrow for most wings, and the round hole at its end
        { op: "gorge", step: 58, wall: 1.9, path: [[1060, 820, 38, 24], [1420, 700, 44, 17], [1700, 860, 50, 15], [1960, 720, 56, 17], [2140, 760, 58, 40]] },
        { op: "hollow", x: 2235, z: 770, r: 118, floor: 60, wall: 5.2 },
        // the head of the Long Cut: a sheer bay the great fall drops into
        { op: "hollow", x: -810, z: -960, r: 200, floor: 14, wall: 6 },
        // two shorter ones: down to the north-west shore, and to the cove in the east
        { op: "gorge", step: 58, wall: 1.9, path: [[-2560, -3180, -8, 120], [-2220, -2660, 4, 60], [-1980, -2180, 60, 34], [-1560, -2020, 150, 30], [-1380, -1720, 250, 40]] },
        { op: "gorge", step: 58, wall: 1.9, path: [[4100, -640, -8, 130], [3420, -520, 3, 56], [2880, -700, 60, 34], [2500, -420, 150, 30], [2240, -520, 236, 40]] },
        // (gravel banks and hummocks on the floors)
        { op: "rolls", scale: 150, amp: 8 },
        { op: "stack", x: -2300, z: -3560, r: 44, h: 92 }, { op: "stack", x: -2408, z: -3488, r: 26, h: 58 }, { op: "stack", x: 900, z: -4080, r: 52, h: 110 }, { op: "stack", x: 4320, z: -900, r: 34, h: 64 },
    ],
    // the river of the Long Cut, deep and slow, with pools broad enough for a school of hippos (below)
    rivers: [{ id: "cut", name: "the Long Cut's river", path: [[-800, -930, 12.5, 28], [-690, -860, 12.3, 24], [-588, -890, 12.15, 21], [-500, -830, 12, 24], [-460, -663, 11.8, 21], [-340, -540, 11.6, 24], [-391, -375, 11.3, 21], [-520, -260, 11, 24], [-514, -86, 10.8, 21], [-420, 60, 10.6, 24], [-247, 45, 10.3, 21], [-90, 120, 10, 24], [-78, 286, 9.8, 21], [20, 420, 9.6, 24], [153, 428, 9.3, 21], [250, 520, 9, 24], [424, 492, 8.05, 21], [560, 380, 7.1, 24], [660, 510, 7.05, 21], [760, 640, 7, 24], [811, 724, 6.75, 21], [1009, 736, 6.25, 21], [1060, 820, 6, 24], [1083, 993, 5.5, 21], [1190, 1130, 5, 24], [1175, 1229, 4.75, 21], [995, 1321, 4.25, 21], [980, 1420, 4, 24], [1084, 1483, 3.83, 21], [1143, 1717, 3.5, 21], [1350, 1843, 3.17, 21], [1380, 1960, 3, 24], [1437, 2047, 2.92, 21], [1620, 2103, 1.98, 21], [1700, 2150, 1.35, 24], [1788, 2133, 1.05, 21], [1953, 2052, 0.95, 21], [2050, 2080, 0.95, 24], [2081, 2189, 0.84, 21], [2285, 2291, 0.73, 21], [2348, 2509, 0.61, 21], [2450, 2560, 0.61, 24], [2750, 2700, 0.61, 40], [3150, 2950, 0.61, 55]], depth: 3.2, bank: 18, wall: 0.35, flat: true }, { id: "braid1", name: "a braid of the river", path: [[2250, 2330, 1.35, 12], [2520, 2400, 1.2, 14], [2760, 2520, 1.05, 16], [2950, 2680, 0.85, 14], [3200, 2900, 0.65, 18]], depth: 1.4, bank: 5, wall: 0.05, flat: true }, { id: "braid2", name: "a braid of the river", path: [[2450, 2560, 1.3, 12], [2560, 2760, 1.15, 13], [2830, 2870, 0.9, 15], [3050, 3060, 0.65, 18]], depth: 1.4, bank: 5, wall: 0.05, flat: true }],
    falls: [
        // the great fall at the head of the Cut, and the side gorge's own where it hangs over the main one
        { id: "head", name: "the Head of the Cut", lip: [-810, 279, -1268], foot: [-810, 13, -1125], width: 46 },
        { id: "side", name: "the side door's fall", lip: [1175, 39, 804], foot: [1125, 7, 815], width: 16 },
    ],
    lakes: [
        // where the animals' developer puts the hippos (and elephants on the gravel beside them): the Broad Water [560, 380] and the Lower Pool [1700, 2150];
        // the Fall's Pool [-800, -900] for elephants; all 4 to 6 m deep
        { id: "broad", name: "the Broad Water", soft: true, level: 7.1, depth: 6, path: [[760, 520, 30], [600, 420, 85], [500, 330, 80], [360, 420, 32]] },
        { id: "lower", name: "the Lower Pool", soft: true, level: 1.3, depth: 5, path: [[1520, 2070, 30], [1700, 2150, 75], [1900, 2120, 60], [2000, 2090, 40]] },
        { id: "plunge", name: "the Fall's Pool", soft: true, level: 12.5, depth: 8, path: [[-690, -880, 45], [-800, -930, 100], [-900, -930, 60]] },
        { id: "eye", name: "the Cool Eye", x: 2235, z: 770, level: 66, depth: 12, soft: true, ring: [[0, 84], [50, 92], [100, 80], [150, 88], [200, 94], [250, 82], [300, 90]] },
    ], isletsInLake: [],
    places: [
        { key: "sands", main: true, name: "Highshade", x: -2790, z: 2700, hdg: 136, len: 720, surf: "dirt", slope: 0, elev: 5 },
        { key: "shade", name: "The Shade", x: -1250, z: 760, hdg: 70, len: 480, surf: "gravel", slope: 0.01, elev: 268, R: 260 },
    ],
    wind: { from: 50, spd: 4.4 },
    solids: [
        // the Lintel: a bridge of stone the gorge left standing, level with the top on both sides
        { id: "lintel", cell: 4, chain: [[985, 226, 1934, 46], [1062, 236, 1846, 34], [1138, 246, 1759, 24], [1215, 250, 1671, 19], [1292, 247, 1583, 22], [1368, 237, 1496, 33], [1452, 226, 1400, 46]] },
        // and two more arches higher up the Cut, to fly under
        { id: "window", cell: 4, rough: 2.6, melt: 9, chains: [[[324, 227, 124, 50], [311, 235, 219, 36], [302, 247, 301, 28], [287, 253, 394, 21], [264, 252, 477, 20], [260, 250, 565, 22], [250, 246, 656, 23], [232, 241, 745, 33], [221, 230, 830, 49]], [[287, 225, 125, 50], [275, 240, 215, 32], [263, 246, 302, 27], [261, 251, 385, 21], [247, 249, 481, 21], [232, 253, 560, 23], [218, 243, 652, 25], [202, 236, 743, 37], [187, 224, 826, 48]], [[309, 145, 125, 39], [296, 197, 214, 26], [283, 226, 302, 17], [270, 239, 390, 11], [256, 242, 478, 9], [243, 240, 566, 11], [230, 227, 654, 17], [217, 198, 742, 26], [203, 147, 831, 39]]] },
        { id: "needle", cell: 4, rough: 2.6, melt: 9, chains: [[[-163, 122, -337, 50], [-182, 142, -233, 36], [-195, 167, -140, 28], [-214, 186, -37, 21], [-241, 198, 57, 20], [-250, 208, 156, 22], [-265, 217, 259, 23], [-288, 225, 358, 33], [-303, 227, 453, 49]], [[-200, 120, -337, 50], [-217, 147, -238, 32], [-234, 166, -140, 27], [-240, 184, -47, 21], [-258, 195, 60, 21], [-278, 211, 151, 23], [-297, 214, 253, 25], [-318, 220, 355, 37], [-336, 221, 448, 48]], [[-178, 40, -337, 39], [-196, 104, -238, 26], [-214, 146, -140, 17], [-231, 172, -41, 11], [-249, 188, 58, 9], [-267, 198, 157, 11], [-285, 198, 256, 17], [-303, 182, 354, 26], [-320, 144, 453, 39]]] },
        // the ring of stones on the flat hill
        { id: "ring", cell: 0.6, rough: 0.16, stones: { at: [1150, -1420, 379.1], r: 15, n: 9, h: [2.6, 3.5], w: 0.9, door: 214, gone: [5] } },
        // and the ninth, left lying on the beach, its end towards the hill
        { id: "ninth", cell: 0.6, rough: 0.16, chain: [[-1700.9, 18, 3561.5, 0.85], [-1700, 18.05, 3560, 0.95], [-1699.1, 17.95, 3558.5, 0.75]] },
    ],
    mists: [],
    // (stand: the umbrella trees, which only the headset build has; here nothing grows yet; elders: giants by themselves, [x, z, scale, which: 0 bent, 1 wide, 2 many-limbed])
    // for the animals' developer (tests keep these free of trees): hippos in the Broad Water [560, 380] and the Lower Pool [1700, 2150];
    // elephants on the gravel by the Fall's Pool [-800, -900] and at [250, 560]; giraffes and zebras on the open table round [300, -800] and
    // [-1900, 200]
    // (the last of the elders are young thorn trees round the giraffes' haunts, their crowns under the giraffes' heads)
    woods: { stand: "umbrella", clear: [[560, 380, 150], [1700, 2150, 160], [-800, -900, 170], [250, 560, 90], [300, -800, 260], [-1900, 200, 280], [55, -310, 150], [-2390, -290, 150], [-2565, 95, 150]], elders: [[300, 80, 6.8, 1], [700, -450, 3, 0], [-200, -1500, 2.6, 2], [-1900, 1000, 3.2, 1], [1650, -300, 2.8, 0], [-2300, -500, 2.5, 1], [200, 1500, 3, 2], [-900, 560, 2.0, 0], [-1374, 860, 1.9, 1], [-1249, 644, 1.8, 2], [-1073, 752, 1.9, 0], [-1500, 906, 1.8, 1], [-1553, 815, 1.9, 2], [-1580, 948, 1.9, 0], [-1624, 828, 1.8, 1], [-1666, 992, 2.0, 2], [-1718, 849, 1.9, 0], [1065, 1874, 1.9, 1], [980, 1740, 1.8, 0], [870, 1220, 1.9, 2], [1180, 1060, 1.8, 1], [1320, 900, 1.7, 0], [-150, 400, 1.9, 1], [-460, -390, 1.8, 2], [67, -303, 0.3, 0], [33, -306, 0.27, 1], [70, -331, 0.33, 2], [58, -280, 0.29, 0], [27, -335, 0.31, 1], [99, -311, 0.26, 2], [31, -287, 0.34, 0], [56, -329, 0.25, 1], [85, -272, 0.3, 2], [-2385, -277, 0.3, 0], [-2409, -300, 0.27, 1], [-2365, -296, 0.33, 2], [-2406, -265, 0.29, 0], [-2396, -327, 0.31, 1], [-2355, -263, 0.26, 2], [-2423, -288, 0.34, 0], [-2377, -304, 0.25, 1], [-2391, -242, 0.3, 2], [-2553, 88, 0.3, 0], [-2572, 116, 0.27, 1], [-2576, 71, 0.33, 2], [-2537, 107, 0.29, 0], [-2601, 108, 0.31, 1], [-2544, 56, 0.26, 2], [-2557, 127, 0.34, 0], [-2581, 85, 0.25, 1], [-2518, 87, 0.3, 2]], slope: [0.8, 0.5], line: [2, 4], giants: 0, palms: 0, green: [1, 0, 90000, 1], glades: [], groves: [] },
    finds: [
        { id: "lintel", name: "The Lintel", at: [1200, 1686], how: "gate", hdg: 312, w: 95, y: [18, 228], coins: 150, hint: "Follow the Long Cut up from the sea. Somewhere in it you will be in the shade of something that is not a cloud.", text: "The river took the wall and left the beam over the door. The river has gone since. The door is still open." },
        { id: "eye", name: "The Cool Eye", at: [2235, 770], how: "near", r: 190, agl: 230, coins: 110, hint: "The Long Cut has a side door on the right-hand bank, too narrow for most wings. It leads to the only water on the island.", text: "Round, green and twelve metres deep, at the bottom of a hole with the sky for a lid. Every hoofprint on Highshade leads here, or away from here." },
        { id: "first", name: "The First Umbrella", at: [-900, 560], how: "near", r: 190, agl: 90, coins: 70, hint: "One tree by the strip on the top is half as large again as the rest, and stands by itself.", text: "All the others stand at a polite distance. Its shade is eighteen paces across at noon. Somebody has measured it, and cut a small mark in the stone every year, and it has not moved." },
        { id: "ring", name: "Nine Less One", at: [1150, -1420], how: "near", r: 260, agl: 90, coins: 80, hint: "The flat hill on the north side is the highest seat on the island. Somebody set out chairs.", text: "Eight stones in a ring for nine. The ninth lies on the beach, seven kilometres off, with a rope's groove worn round it. They must have changed their minds about halfway up." },
        { id: "cellar", name: "The Cellar", at: [-2080, -2400], how: "near", r: 260, agl: 160, coins: 60, hint: "In the short gorge on the north-west side fat little trees sit on every ledge, like bottles on a shelf.", text: "Each of them holds a barrel of water and will not say so. The pink flowers come out before the leaves do, in the driest week of the year, out of what can only be pride." },
        { id: "chimneys", name: "Between the Chimneys", at: [-2362, -3519], how: "gate", hdg: 146, w: 60, y: [2, 55], coins: 120, hint: "Two pillars stand in the sea off the north-west cove, a tall one and a short one, not quite touching.", text: "Room for a pair of wings and a held breath. The gulls on the short one looked down at you, which few can say of gulls." },
        { id: "mile", name: "The White Mile", at: [-1700, 3560], how: "near", r: 240, agl: 60, coins: 50, hint: "Fly low along the great white beach in the south, and look for the stone that has no business there.", text: "One long stone, a groove round its middle, and forty metres of drag mark that the wind has never quite filled in. It points at the hill." },
        { id: "shade", name: "The Shade", at: [-1250, 760], how: "near", r: 200, agl: 30, coins: 90, hint: "There is a strip up on the top, among the trees. The cliff comes first, then the wheels.", text: "It is ten degrees cooler under the crowns than over them. Whoever laid out the strip took down no tree for it. They only asked the wind where it wanted to blow." },
        { id: "dark", name: "Folded for the Night", at: [300, -300], how: "near", r: 900, agl: 160, night: true, coins: 100, hint: "Come over the middle of the island after dark, low and slowly.", text: "The bats come out from under the umbrellas all at once, as if somebody had shaken them. For a moment the trees seem to be the ones that are leaving." },
    ],
    complete: { coins: 600, text: "All nine. In the ring of stones, where the ninth should be, there is a flat place just the size of one flying machine. It would seem that they were expecting you." },
    props: [],
    // the great animals: river horses in the shallow margins of the deep pools (surf: where they rush to from a low pass), the
    // elephants' line over the river plain and the old tusker by the elder tree, giraffes on the crests, zebras on the table
    haunts: {
        h_broad: { at: [360, 410], r: 30, do: "wallow" }, h_broad_bank: { at: [480, 480], r: 25, do: "rest" }, d_broad: { at: [385, 398], r: 20, do: "rest" },
        h_east: { at: [670, 400], r: 25, do: "wallow" }, d_east: { at: [730, 490], r: 20, do: "rest" },
        h_lower: { at: [1720, 2100], r: 30, do: "wallow" }, h_lower_bank: { at: [1890, 2040], r: 25, do: "rest" }, d_lower: { at: [1670, 2110], r: 20, do: "rest" },
        e_pool: { at: [-800, -800], r: 40, do: "graze" }, e_plain: { at: [-640, -720], r: 40, do: "graze" }, e_gorge: { at: [250, 560], r: 35, do: "graze" }, e_gorge2: { at: [170, 640], r: 35, do: "graze" },
        e_elder: { at: [330, 110], r: 25, do: "rest" },
        g_table: { at: [55, -310], r: 35, do: "graze" }, g_west: { at: [-2390, -290], r: 35, do: "graze" }, g_far: { at: [-2565, 95], r: 35, do: "graze" },
        z_west: { at: [-1800, 300], r: 90, do: "graze" }, z_shade: { at: [-1100, 660], r: 90, do: "graze" }, z_sands: { at: [-2500, 2440], r: 90, do: "graze" }, z_table: { at: [280, -820], r: 80, do: "graze" },
    }, trails: [["e_pool", "e_plain"], ["e_gorge", "e_gorge2"]],
    herds: [
        { species: "hippo", n: 16, haunts: ["h_broad"], surf: "d_broad" }, { species: "hippo", n: 7, haunts: ["h_broad_bank"], surf: "d_broad" },
        { species: "hippo", n: 12, haunts: ["h_east"], surf: "d_east" }, { species: "hippo", n: 16, haunts: ["h_lower"], surf: "d_lower" }, { species: "hippo", n: 6, haunts: ["h_lower_bank"], surf: "d_lower" },
        { species: "hippo", n: 1, haunts: ["h_broad"], stay: true, size: 1.75, yawns: true },
        { species: "elephant", n: 22, haunts: ["e_pool", "e_plain"] }, { species: "elephant", n: 14, haunts: ["e_gorge", "e_gorge2"] },
        { species: "elephant", n: 1, haunts: ["e_elder"], stay: true, size: 1.9 },
        { species: "giraffe", n: 9, haunts: ["g_table"] }, { species: "giraffe", n: 8, haunts: ["g_west", "g_far"] },
        { species: "zebra", n: 60, haunts: ["z_west"] }, { species: "zebra", n: 50, haunts: ["z_shade"] }, { species: "zebra", n: 50, haunts: ["z_sands"] }, { species: "zebra", n: 40, haunts: ["z_table"] },
    ],
    life: [
        { model: "reed", n: 500, rim: "braid1", move: "still", at: [0, 0], r: 1, size: 1.2 }, { model: "reed", n: 400, rim: "braid2", move: "still", at: [0, 0], r: 1, size: 1.2 }, { model: "reed", n: 900, rim: "cut", move: "still", at: [0, 0], r: 1, size: 1.3 },
        { model: "gull_flying", n: 70, at: [-2392, -3505], r: 260, y: [30, 150], abs: true, move: "circle", ring: [25, 100], speed: 10, stir: 380, size: 1.7 },
        { model: "gull_flying", n: 36, at: [-2600, 3300], r: 320, y: [12, 60], abs: true, move: "circle", ring: [20, 80], speed: 10, stir: 300, size: 1.4 },
        { model: "eagle_soaring", n: 4, at: [1300, 1500], r: 260, y: [300, 420], abs: true, move: "circle", ring: [60, 140], speed: 12, size: 1.6 },
        { model: "crab", n: 20, at: [-1700, 3900], r: 200, move: "crawl", where: "beach", size: 1.4 },
    ],
};

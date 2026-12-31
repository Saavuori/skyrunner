// Lanternwell, the island with the fallen roof: one island of the list in ../epic.js, whose header says what every field is. A limestone
// table with a cave right through it: down the well, along the hall, out by the sea gate (`cave`: world/cave.js). (Drawn by world/caveview.js.)
export const VERSION = 1;
export default {
    key: "lanternwell", name: "Lanternwell", n: 980, type: "tropical", look: "basin", whole: true,
    // (the colour of its shallows, and its bed under them)
    water: [0.13, 0.55, 0.58], seabed: { sand: [0.4, 0.43, 0.34], wet: [0.24, 0.25, 0.18], patch: [0.16, 0.2, 0.13] },
    land: { turf: 1.25, sheer: 1.35, open: 0.3, knolls: 0.2, bed: 38 },
    blurb: "a green table of limestone with a hole in it, and a light at the bottom of the hole",
    at: [-18000, 8500], R: 4500, top: 430, seed: 6121,
    relief: [
        { op: "coast", cap: 34, ring: [[0, 3500, 60], [16, 3800, 90], [32, 3650, 20], [46, 3250, 40], [58, 2700, 60], [70, 1980, 20], [80, 1640, 0], [92, 1560, 0], [103, 1640, 0], [114, 2050, 20], [126, 2850, 70], [140, 3500, 40], [156, 3750, 10], [172, 3450, 0], [188, 3600, 20], [204, 3850, 70], [222, 3500, 30], [240, 3300, 0], [256, 3650, 40], [272, 3900, 90], [290, 3650, 40], [306, 3300, 10], [322, 3550, 60], [340, 3750, 80]] },
        // the table: sheer to the sea in the east, where the gate is, wooded slopes under it on the other sides
        { op: "table", x: 0, z: 0, wall: 2.8, ring: [[0, 2650, 352], [16, 2950, 372], [32, 2800, 358], [46, 2500, 344], [58, 2150, 330], [70, 1690, 318], [80, 1470, 306], [92, 1440, 300], [103, 1500, 308], [114, 1760, 322], [126, 2250, 340], [140, 2700, 356], [156, 2850, 372], [172, 2600, 366], [188, 2700, 350], [204, 2950, 342], [222, 2700, 350], [240, 2500, 366], [256, 2750, 384], [272, 2950, 392], [290, 2800, 378], [306, 2500, 360], [322, 2700, 350], [340, 2850, 346]] },
        // rounded hills and hollows on it
        { op: "dome", x: -1650, z: 1150, h: 420, r: 640, crown: [452, 120], humps: [[-260, 170, 390, 300], [210, 250, 384, 260]] },
        { op: "dome", x: 1050, z: 1650, h: 396, r: 520, crown: [424, 90], humps: [[230, 120, 372, 240]] },
        { op: "dome", x: 380, z: -1900, h: 412, r: 560, crown: [440, 100], humps: [[-240, 140, 385, 260]] },
        { op: "hollow", x: -300, z: 1500, r: 190, floor: 286, wall: 0.7 },
        { op: "hollow", x: 1350, z: -1050, r: 120, floor: 274, wall: 0.8 },
        { op: "rough", scale: 330, amp: 26 },
        { op: "bands", step: 44, k: 0.55, above: 40 },
        { op: "rough", scale: 110, amp: 9 },
        // the dip in the table round the second opening, and the Stair, the valley that leads down into the well: a notch in the table's edge, seen from the sea
        { op: "hollow", x: 455, z: 155, r: 60, floor: 262, wall: 0.55 },
        { op: "cut", path: [[-3050, -1960, 130, 380], [-2620, -1690, 178, 290], [-2250, -1430, 240, 170], [-1700, -1040, 280, 78], [-1290, -900, 262, 84], [-980, -660, 228, 74], [-760, -495, 214, 70]], wall: 1.15 },
        // (its walls stand in steps, not in one slope)
        { op: "rough", scale: 74, amp: 15 },
        { op: "bands", step: 23, k: 0.6, above: 205 },
        // the way in from the sea: the scree cleared from before the gate
        { op: "cut", path: [[1624, 40, -11, 58], [1700, 37, -11, 74], [1900, 20, -13, 112], [2500, -40, -16, 190]], wall: 0.8, bank: [22, 0.52] },
        // towers standing in the bay and off the north-west
        { op: "stack", x: 2050, z: -430, r: 52, h: 128 }, { op: "stack", x: 2260, z: -300, r: 34, h: 82 }, { op: "stack", x: 2150, z: 560, r: 60, h: 146 }, { op: "stack", x: 1890, z: 690, r: 32, h: 70 },
        { op: "stack", x: -2750, z: -2850, r: 56, h: 110 }, { op: "stack", x: -2950, z: -2640, r: 30, h: 60 },
    ],
    rivers: [
        { id: "brook", name: "the Thimble", depth: 1.1, wall: 0.7, bank: 26, path: [[-1330, 640, 331, 7], [-1130, 380, 327, 7], [-960, 130, 323, 7], [-830, -90, 319, 7], [-786, -270, 316.5, 6]] },
    ],
    falls: [], lakes: [], isletsInLake: [],
    places: [
        { key: "table", main: true, name: "Lanternwell", x: -1500, z: -1950, hdg: 62, len: 520, surf: "grass", slope: 0, elev: 352 },
    ],
    wind: { from: 80, spd: 3 },
    solids: [],
    cave: {
        hall: [[-960, -655, 176, 74], [-700, -450, 208, 126], [-470, -285, 214, 94], [-230, -115, 210, 87], [20, 40, 206, 86], [240, 125, 203, 86], [470, 152, 200, 90], [760, 118, 192, 86], [1040, 80, 164, 82], [1230, 62, 120, 66], [1370, 53, 88, 52], [1530, 44, 82, 56]],
        gate: [1500, 45, 50, 84],   // where it comes out over the sea: x, z, half its width, its top
        wells: [
            { id: "well", x: -700, z: -450, turn: 127, long: 188, wide: 130, bell: 0.26, rim: 318, foot: 120 },
            { id: "lamp", x: 455, z: 155, turn: 80, long: 92, wide: 76, bell: 0.3, rim: 262, foot: 150 },
        ],
        stones: [
            [-300, -120, 60, 17], [-272, -88, 34, 9], [-330, -140, 26, 7],   // three groups before the second opening, each on the side the way leaves free
            [-20, -45, 60, 18], [12, -34, 40, 11], [-52, -52, 30, 8], [28, -52, 22, 6],
            [205, 185, 58, 16], [236, 176, 36, 10], [178, 180, 28, 7],
            [655, 88, 56, 15], [688, 76, 34, 9], [628, 92, 24, 6],   // and two over the bar
            [900, 150, 44, 13], [928, 140, 28, 8],
        ],
        under: {
            R: 1700,
            land: { turf: 1.6, sheer: 1.6, open: 0, knolls: 0.1 },
            relief: [
                { op: "cavefloor", path: [[-960, -655, 24, 0], [-700, -450, 17, 0], [-440, -265, 13, 0], [-200, -95, 10, 0], [60, 60, 8, 0], [300, 135, 6, 0], [500, 148, 5, 0], [760, 118, 3.2, 0], [1040, 80, 1.8, 0], [1170, 66, -2.2, 0], [1300, 57, -8, 0], [1560, 42, -11, 0]],
                    // (and fallen blocks standing out of the water, so that its shore is a ragged one)
                    heaps: [[-665, -480, 30, 120], [452, 118, 21, 74], [-820, -560, 14, 80],
                        [-470, -215, 8, 20], [-452, -236, 6, 11], [-355, -252, 9, 30], [-300, -105, 7, 17], [-228, -140, 10, 14], [-130, -62, 6, 24], [-58, 38, 9, 13], [-44, 56, 6, 10],
                        [62, 8, 7, 28], [96, 122, 8, 16], [185, 70, 9, 34], [232, 168, 6, 12], [330, 112, 8, 22], [358, 212, 7, 26]] },
            ],
            rivers: [
                { id: "under", name: "the Quiet", depth: 1.7, wall: 0.5, bank: 9, path: [[-770, -338, 13.6, 13], [-600, -318, 12.4, 30], [-500, -268, 11.4, 62], [-405, -228, 10.4, 40], [-290, -165, 9.1, 82], [-200, -92, 7.8, 58], [-80, -30, 6.6, 92], [30, 52, 5.4, 52], [150, 105, 4.6, 84], [280, 150, 3.8, 46], [390, 182, 3.2, 62], [500, 196, 2.7, 36], [770, 178, 1.5, 24], [1040, 138, 0.7, 42], [1150, 112, 0.3, 66]] },
            ],
            falls: [{ id: "thread", name: "the Lantern's Thread", lip: [-775, 316.5, -333], foot: [-764, 13.6, -349], width: 28, sheer: true }],
            lakes: [],
            places: [{ key: "bar", name: "The Gravel Bar", x: 850, z: 70, hdg: 87.8, len: 460, surf: "gravel", slope: 0, elev: 3.2, hidden: true, unmarked: true, R: 200 }],
            // where the thread comes down
            mists: [{ x: -760, z: -352, y: 20, r: 22, h: 16, n: 6, size: 46, wide: 1.4, strength: 0.4, kind: 0 }],
            // (the last glades: the way on foot from the bar into the trees under the second opening)
            woods: { slope: [0.8, 0.55], line: [900, 1000], giants: 0.05, palms: 0, stars: 0.12, lit: [[-665, -470, 150], [455, 140, 118], [-560, -380, 70]], glades: [[850, 72, 330], [-230, -115, 210], [30, 45, 170], [1200, 60, 160], [522, 124, 7], [510, 120, 7], [498, 117, 7], [486, 114, 8], [474, 112, 12]], groves: [] },
            // the lamplighters' camp under the trees, and what they left along the way there and in the dark bend
            props: [
                { pack: "tent", at: [556, 112], hdg: 250, s: 1.8 }, { pack: "tent", at: [563, 122], hdg: 290, s: 1.8 }, { pack: "campfire_ring", at: [551, 121], hdg: 0, s: 1.2 }, { pack: "crates_stack", at: [562, 105], hdg: 20, s: 1.2 }, { pack: "rope_coil", at: [557, 105], hdg: 0, s: 1.6 }, { pack: "backpack", at: [555, 117], hdg: 60 }, { pack: "ladder", at: [566, 112], hdg: 100, s: 1.2 },
                { pack: "signpost", at: [628, 121], hdg: 265, s: 1.3 }, { pack: "rope_coil", at: [-690, -400], hdg: 0, s: 1.6 }, { pack: "crate_wood", at: [-686, -398], hdg: 30 }, { pack: "rowboat", at: [1012, 104], hdg: 80 },
            ],
            // plants that shine in the dark: the bend, the far wall of the hall, the lights over them on the roof (up: m over the floor), and along the path
            glow: [
                { x: -205, z: -75, r: 62, n: 130 }, { x: 20, z: 75, r: 66, n: 140 }, { x: -120, z: -20, r: 150, n: 420, trees: true, up: [70, 175] }, { x: 730, z: 150, r: 36, n: 60 }, { x: 960, z: 110, r: 40, n: 50 },
                { x: 652, z: 124, r: 4, n: 9 }, { x: 624, z: 127, r: 4, n: 9 }, { x: 596, z: 128, r: 4, n: 9 }, { x: 572, z: 130, r: 4, n: 8 }, { x: 542, z: 131, r: 4, n: 9 }, { x: 516, z: 129, r: 3, n: 8 }, { x: 492, z: 121, r: 3, n: 8 },
                // and a line of them along the Quiet, now on one bank and now on the other, to fly by
                { x: -569, z: -235, r: 5, n: 9 }, { x: -454, z: -228, r: 5, n: 9 }, { x: -382, z: -135, r: 5, n: 9 }, { x: -262, z: -108, r: 5, n: 9 }, { x: -192, z: -5, r: 5, n: 9 }, { x: -73, z: 9, r: 5, n: 9 },
                { x: -1, z: 104, r: 5, n: 9 }, { x: 112, z: 106, r: 5, n: 9 }, { x: 192, z: 185, r: 5, n: 9 }, { x: 297, z: 167, r: 5, n: 9 }, { x: 387, z: 226, r: 5, n: 9 }, { x: 487, z: 185, r: 5, n: 9 },
                { x: 583, z: 227, r: 5, n: 9 }, { x: 671, z: 164, r: 5, n: 9 }, { x: 773, z: 203, r: 5, n: 9 }, { x: 861, z: 137, r: 5, n: 9 },
            ],
            life: [
                { model: "songbird", n: 70, at: [-690, -440], r: 50, y: [90, 270], abs: true, move: "circle", ring: [14, 52], speed: 15, stir: 150, size: 2.6, tint: "#2c2a2e", hours: [5.5, 17.7] },
                { model: "butterfly_b", n: 40, at: [460, 125], r: 44, y: [0.8, 9], move: "flutter", size: 2.2, hours: [6.5, 18] }, { model: "butterfly_a", n: 40, at: [-655, -470], r: 60, y: [0.8, 9], move: "flutter", size: 2.2, hours: [6.5, 18] },
                { model: "crab", n: 30, at: [1105, 80], r: 70, move: "crawl", where: "beach", size: 1.4 }, { model: "heron", n: 5, at: [700, 200], r: 60, move: "wade", size: 1.15 },
            ],
        },
    },
    mists: [
        { x: -700, z: -450, y: 352, r: 120, h: 70, n: 26, size: 120, wide: 1.5, strength: 0.44, kind: 1 },
        { x: -660, z: -480, y: 440, r: 100, h: 90, n: 16, size: 150, wide: 1.4, strength: 0.32, kind: 1 },
        { x: 455, z: 155, y: 285, r: 60, h: 40, n: 10, size: 90, wide: 1.5, strength: 0.4, kind: 1 },
    ],
    woods: { slope: [0.8, 0.58], line: [600, 700], giants: 0.09, palms: 110, stars: 0.06, glades: [[-1500, -1950, 190], [-1900, -1230, 120], [-1300, 640, 60], [-1470, -1580, 84], [-1466, -1507, 90], [-1428, -1442, 73], [-1412, -1372, 98], [-1415, -1297, 70], [-1384, -1230, 95], [-1355, -1163, 77], [-1360, -1088, 85], [-1341, -1018, 89], [-1304, -953, 74], [-1302, -880, 97], [-1050, 300, 84], [-1005, 238, 90], [-992, 161, 73], [-959, 93, 98], [-907, 35, 70], [-887, -39, 95], [-865, -112, 77], [-812, -170, 85], [-782, -239, 89], [-767, -316, 74], [300, -620, 84], [373, -622, 90], [438, -657, 73], [508, -671, 98], [583, -665, 70], [650, -694, 95], [717, -720, 77], [792, -712, 85], [861, -729, 89], [927, -764, 74], [1000, -763, 97]], groves: [[-300, 1500, 260, 0.2]] },
    finds: [
        { id: "rim", name: "The Breathing Hole", at: [-700, -450], how: "near", r: 135, below: 285, coins: 60, hint: "In the middle of Lanternwell the ground stops. In the morning, cloud comes up out of the place where it was.", text: "It breathes out until noon and in until dark. There are whole trees down there, and they are not even the bottom of it." },
        { id: "thread", name: "The Lantern's Thread", at: [-764, -349], how: "near", r: 80, below: 230, coins: 70, hint: "The Thimble is a very small river. Follow it to where it runs out of island.", text: "Three hundred metres down, and most of it arrives as rain. The ferns at the bottom have never been dry." },
        { id: "bend", name: "The Low Stars", at: [-90, -10], how: "near", r: 95, below: 200, coins: 90, hint: "Between the two openings the hall bends, and there neither of them lights it. Something else does.", text: "Threads of light on the roof, each with a small patient hunter at the top of it. They go out when they hear an engine, and forget about it again." },
        { id: "lamp", name: "The Second Lantern", at: [455, 145], how: "near", r: 75, below: 190, hours: [9.5, 14.5], coins: 80, hint: "In the middle of the day a post of light stands in the hall, with a wood round its foot.", text: "The trees under it lean in, all of them, towards a piece of sky no bigger than a field." },
        { id: "gate", name: "The Sea Gate", at: [1496, 45], how: "gate", hdg: 86, w: 46, y: [2, 86], coins: 120, hint: "The river under Lanternwell reaches the sea. So can you.", text: "Out of the dark at a hundred knots, and the whole sky at once. Wear the good sunglasses." },
        { id: "bar", name: "The Gravel Bar", at: [850, 72], how: "land", place: "bar", coins: 150, hint: "Where the hall is widest the river has left a long bank of gravel, as flat as a runway and just as dry.", text: "Somebody has raked it. The rake is not here, and neither are they, but it was done with great care." },
        { id: "camp", name: "The Lamplighters' Camp", at: [557, 116], how: "near", r: 26, below: 22, coins: 100, hint: "Leave the aircraft on the gravel and follow the small lights upstream, on foot.", text: "Two tents and a very long rope. 'Day 19. We have stopped lighting the lamps at noon. Day 20. We have stopped going up for the night.'" },
        { id: "bats", name: "The Evening Smoke", at: [-700, -450], how: "near", r: 520, below: 620, hours: [17.7, 19.7], coins: 90, hint: "Just after sunset, smoke stands over Lanternwell, and nothing down there is burning.", text: "Not smoke. Every one of them turns left at the top. The lamplighters asked why, for a whole month, and wrote down: 'Habit.'" },
    ],
    complete: { coins: 600, text: "All eight. In the lamplighters' box there is one lamp left, full, with a label on it: 'For whoever comes in last. Please leave it burning.'" },
    // wild boar in families, sows with their striped young: on the short grass beside the strip, off both its ends, and out from the
    // cave's mouth
    haunts: {
        beside: { at: [-1425, -1835], r: 70, do: "graze" }, across: { at: [-1580, -2070], r: 70, do: "graze" },
        // along the three open valleys, the path from one end to the other
        v_strip0: { at: [-1470, -1580], r: 30, do: "graze" }, v_strip1: { at: [-1421, -1345], r: 30, do: "graze" }, v_strip2: { at: [-1347, -1116], r: 30, do: "graze" }, v_strip3: { at: [-1303, -879], r: 30, do: "graze" }, v_well0: { at: [-1050, 300], r: 30, do: "graze" }, v_well1: { at: [-944, 100], r: 30, do: "graze" }, v_well2: { at: [-862, -111], r: 30, do: "graze" }, v_well3: { at: [-752, -309], r: 30, do: "graze" }, v_coast0: { at: [300, -620], r: 30, do: "graze" }, v_coast1: { at: [535, -660], r: 30, do: "graze" }, v_coast2: { at: [765, -726], r: 30, do: "graze" }, v_coast3: { at: [1001, -762], r: 30, do: "graze" },
        north: { at: [-1000, -2200], r: 110, do: "graze" }, south: { at: [-1990, -1300], r: 130, do: "graze" }, mouth: { at: [-790, -950], r: 70, do: "graze" },
    },
    // three open valleys along the way one flies (woods.glades), a group kept here and there in them: [kind, how many, x, z];
    // logs: fallen giants, [model, x, z, size, yaw]
    keeps: [["boar", 14, -1415, -1482], ["stag", 3, -1427, -1294], ["boar", 7, -1330, -1132], ["boar", 2, -1342, -944], ["stag", 11, -1018, 165], ["boar", 2, -869, -14], ["boar", 9, -821, -242], ["boar", 6, 399, -671], ["stag", 2, 585, -653], ["boar", 16, 749, -744], ["stag", 4, 935, -725]],
    logs: [["log_fallen", -1374, -1381, 4.2, 1.3], ["log_fallen", -1392, -1065, 4.2, 3.4], ["log_fallen", -1003, 97, 4.2, 1.3], ["log_fallen", -796, -119, 4.2, 3.4], ["log_fallen", 501, -709, 4.2, 1.3], ["log_fallen", 813, -679, 4.2, 3.4]],
    props: [], trails: [["v_strip0", "v_strip1"], ["v_strip1", "v_strip2"], ["v_strip2", "v_strip3"], ["v_well0", "v_well1"], ["v_well1", "v_well2"], ["v_well2", "v_well3"], ["v_coast0", "v_coast1"], ["v_coast1", "v_coast2"], ["v_coast2", "v_coast3"]], perches: [], bare: [[-1470, -1580, 7], [-1468, -1550, 7], [-1464, -1520, 7], [-1458, -1490, 7], [-1451, -1461, 7], [-1440, -1433, 7], [-1429, -1405, 7], [-1417, -1377, 7], [-1406, -1349, 7], [-1397, -1320, 7], [-1390, -1291, 7], [-1385, -1261, 7], [-1382, -1231, 7], [-1380, -1201, 7], [-1377, -1170, 7], [-1373, -1140, 7], [-1366, -1111, 7], [-1357, -1083, 7], [-1347, -1054, 7], [-1335, -1026, 7], [-1323, -998, 7], [-1313, -970, 7], [-1305, -941, 7], [-1299, -912, 7], [-1050, 300, 7], [-1033, 275, 7], [-1016, 250, 7], [-1002, 223, 7], [-990, 196, 7], [-979, 168, 7], [-970, 139, 7], [-962, 109, 7], [-952, 81, 7], [-941, 53, 7], [-928, 26, 7], [-913, 0, 7], [-896, -25, 7], [-878, -50, 7], [-861, -75, 7], [-846, -101, 7], [-832, -128, 7], [-821, -156, 7], [-811, -184, 7], [-803, -213, 7], [-794, -243, 7], [-784, -271, 7], [300, -620, 7], [330, -621, 7], [360, -624, 7], [390, -628, 7], [419, -635, 7], [448, -645, 7], [477, -655, 7], [505, -666, 7], [533, -676, 7], [562, -684, 7], [592, -690, 7], [622, -694, 7], [652, -696, 7], [682, -697, 7], [713, -699, 7], [743, -702, 7], [772, -708, 7], [801, -716, 7], [830, -725, 7], [858, -736, 7], [886, -747, 7], [915, -756, 7], [944, -764, 7]], glow: [],
    herds: [
        { species: "boar", n: 8, young: 16, haunts: ["beside"] }, { species: "boar", n: 9, young: 18, haunts: ["across"] },
        { species: "boar", n: 10, young: 20, haunts: ["north"] }, { species: "boar", n: 9, young: 16, haunts: ["south"] }, { species: "boar", n: 8, young: 14, haunts: ["mouth"] },
    ],
    life: [
        // thousands of bats, out of the well at dusk, round once and away to the west in one long smoke (move "stream"; to: where they are gone)
        { model: "bat", n: 1000, at: [-700, -450], r: 55, y: [150, 410], abs: true, move: "stream", loose: 24, ring: [18, 52], to: [-2600, 620, -1500], speed: 17, size: 4.2, hours: [17.7, 19.7] },
        { model: "bat", n: 1000, at: [-705, -445], r: 60, y: [150, 430], abs: true, move: "stream", loose: 24, ring: [24, 70], to: [-2600, 650, -1450], speed: 19, size: 3.8, hours: [17.7, 19.7] },
        { model: "bat", n: 900, at: [-695, -455], r: 45, y: [150, 390], abs: true, move: "stream", loose: 24, ring: [12, 40], to: [-2650, 590, -1560], speed: 15, size: 3.4, hours: [17.7, 19.7] },
        { model: "bat", n: 700, at: [-700, -450], r: 70, y: [150, 450], abs: true, move: "stream", loose: 24, ring: [30, 95], to: [-2500, 690, -1350], speed: 21, size: 3.6, hours: [17.7, 19.7] },
        { model: "eagle_soaring", n: 3, at: [-700, -450], r: 200, y: [480, 640], abs: true, move: "circle", ring: [90, 200], speed: 13, size: 1.7, hours: [8, 17] },
        { model: "songbird", n: 50, at: [-900, 900], r: 700, y: [20, 50], move: "circle", ring: [8, 40], speed: 8, stir: 220, size: 2.4, tint: "#f0d050" }, { model: "songbird", n: 40, at: [-1700, -1200], r: 500, y: [20, 50], move: "circle", ring: [8, 40], speed: 8, stir: 220, size: 2.4, tint: "#e05038" },
        { model: "gull_flying", n: 40, at: [2080, -330], r: 260, y: [20, 150], abs: true, move: "circle", ring: [25, 90], speed: 10, stir: 300, size: 1.5 }, { model: "deer_grazing", n: 8, at: [-1560, -1800], r: 200, move: "stand", where: "open", size: 1.05 },
    ],
};

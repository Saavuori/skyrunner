// Lanternwell, the island with the fallen roof: one island of the list in ../epic.js, whose header says what every field is. A limestone
// table with a cave right through it: down the well, along the hall, out by the sea gate (`cave`: world/cave.js). `held`: not in the
// browser game yet, which draws no caves (world/epic.js leaves it out of epicIsles; heldIsles() has it for the tools).
export default {
    key: "lanternwell", name: "Lanternwell", n: 940, type: "tropical", held: true, look: "basin", whole: true,
    land: { turf: 1.25, sheer: 1.35, open: 0.3, knolls: 0.2, bed: 38 },
    blurb: "a green table of limestone with a hole in it, and a light at the bottom of the hole",
    at: [-30000, 24000], R: 4500, top: 430, seed: 6121,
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
        // the dip in the table round the second opening, and the Stair, the valley that leads down into the well
        { op: "hollow", x: 455, z: 155, r: 60, floor: 262, wall: 0.55 },
        { op: "cut", path: [[-2050, -1320, 318, 90], [-1700, -1040, 296, 74], [-1290, -900, 262, 84], [-980, -660, 228, 74], [-760, -495, 214, 70]], wall: 1.15 },
        // the way in from the sea: the scree cleared from before the gate
        { op: "cut", path: [[1452, 47, -10, 58], [1620, 40, -11, 80], [1900, 20, -13, 120], [2500, -40, -16, 200]], wall: 9 },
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
        gate: [1452, 47, 47, 86],   // where it comes out over the sea: x, z, half its width, its top
        wells: [
            { id: "well", x: -700, z: -450, turn: 127, long: 188, wide: 130, bell: 0.26, rim: 318, foot: 120 },
            { id: "lamp", x: 455, z: 155, turn: 80, long: 92, wide: 76, bell: 0.3, rim: 262, foot: 150 },
        ],
        stones: [[-250, -165, 52, 15], [-90, 15, 38, 12], [60, 20, 60, 17], [215, 160, 44, 13], [690, 160, 34, 11], [905, 60, 42, 12]],
        under: {
            R: 1700,
            land: { turf: 1.6, sheer: 1.6, open: 0, knolls: 0.1 },
            relief: [
                { op: "cavefloor", path: [[-960, -655, 24, 0], [-700, -450, 17, 0], [-440, -265, 13, 0], [-200, -95, 10, 0], [60, 60, 8, 0], [300, 135, 6, 0], [500, 148, 5, 0], [760, 118, 3.2, 0], [1040, 80, 1.8, 0], [1170, 66, -2.2, 0], [1300, 57, -8, 0], [1560, 42, -11, 0]],
                    heaps: [[-665, -480, 30, 120], [452, 118, 21, 74], [-820, -560, 14, 80]] },
            ],
            rivers: [
                { id: "under", name: "the Quiet", depth: 1.7, wall: 0.5, bank: 9, path: [[-770, -338, 13.6, 13], [-600, -275, 12.4, 13], [-405, -178, 10.4, 14], [-170, -18, 7.8, 14], [70, 118, 5.4, 15], [290, 192, 3.8, 16], [500, 212, 2.7, 16], [770, 178, 1.5, 17], [1040, 138, 0.7, 20], [1150, 118, 0.3, 26]] },
            ],
            falls: [{ id: "thread", name: "the Lantern's Thread", lip: [-775, 316.5, -333], foot: [-764, 13.6, -349], width: 9 }],
            lakes: [],
            places: [{ key: "bar", name: "The Gravel Bar", x: 850, z: 72, hdg: 82.7, len: 460, surf: "gravel", slope: 0, elev: 3.2, hidden: true, unmarked: true, R: 200 }],
            mists: [],
            woods: { slope: [0.8, 0.55], line: [900, 1000], giants: 0.05, palms: 0, stars: 0.12, lit: [[-665, -470, 150], [455, 140, 118], [-560, -380, 70]], glades: [[850, 72, 330], [-230, -115, 210], [30, 45, 170], [1200, 60, 160]], groves: [] },
        },
    },
    mists: [
        { x: -700, z: -450, y: 352, r: 120, h: 70, n: 26, size: 120, wide: 1.5, strength: 0.44, kind: 1 },
        { x: -660, z: -480, y: 440, r: 100, h: 90, n: 16, size: 150, wide: 1.4, strength: 0.32, kind: 1 },
        { x: 455, z: 155, y: 285, r: 60, h: 40, n: 10, size: 90, wide: 1.5, strength: 0.4, kind: 1 },
    ],
    woods: { slope: [0.8, 0.58], line: [600, 700], giants: 0.09, palms: 110, stars: 0.06, glades: [[-1500, -1950, 190], [-1900, -1230, 120], [-1300, 640, 60]], groves: [[-300, 1500, 260, 0.2]] },
    finds: [],
    complete: { coins: 600, text: "" },
    props: [], haunts: {}, trails: [], herds: [], perches: [], bare: [], glow: [], life: [],
};

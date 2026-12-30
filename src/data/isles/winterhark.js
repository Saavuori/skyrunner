// Winterhark, the ice fjord: a long inlet between dark mountains with a glacier's front across its head. One island of the list in ../epic.js, whose
// header says what every field is.
// its bed: x, z, the floor, half its width
const FJORD = [[-900, 5590, -60, 900], [-560, 4600, -60, 760], [0, 3600, -60, 640], [380, 2600, -60, 620], [400, 1600, -58, 640], [80, 600, -60, 620], [-240, -300, -60, 610], [-200, -1200, -60, 640], [-60, -2000, -60, 660], [-40, -2900, 20, 700], [0, -3900, 260, 760], [0, -4600, 400, 640]];

export default {
    key: "winterhark", name: "Winterhark", n: 990, type: "volcanic", look: "basin", whole: true,
    // a cold green water over dark gravel (data/reef.js CLEAR and FLOOR's kinds of numbers)
    water: { absorb: [0.4, 0.16, 0.2], scatter: [0.004, 0.05, 0.042] }, seabed: { sand: [0.12, 0.125, 0.11], wet: [0.06, 0.062, 0.055], patch: [0.05, 0.065, 0.045] },
    land: { turf: 0.42, craggy: 0.2, sheer: 1.0, soft: 0.6, knolls: 0.1, scree: 2.2, open: 1, face: 0.9 },
    blurb: "a long cold water with a river of ice at its head",
    at: [25500, -30000], R: 5600, top: 1420, seed: 6421,
    relief: [
        { op: "coast", cap: 360, ring: [[0, 4850, 60], [17, 4550, 110], [32, 4500, 70], [48, 3800, 120], [62, 3850, 60], [76, 3300, 130], [88, 3900, 40], [100, 3700, 90], [112, 3350, 30], [124, 4050, 120], [138, 4350, 40], [150, 4700, 120], [163, 5050, 50], [176, 4500, 20], [188, 4900, 20], [200, 5000, 40], [212, 4700, 60], [226, 4000, 120], [240, 4050, 60], [254, 3900, 90], [266, 3250, 20], [278, 3750, 40], [290, 3450, 150], [302, 3950, 60], [316, 3900, 120], [330, 4550, 70], [344, 4500, 90]] },
        // the mountains on both sides, spurs and saddles between them, and the ground the ice comes down from
        { op: "crest", path: [[1100, 4500, 420, 650], [1650, 3800, 820, 900], [1750, 3000, 1080, 1000], [2150, 2350, 760, 850], [2350, 1500, 980, 900], [1900, 650, 1150, 1000], [1650, -250, 860, 950], [1950, -1050, 1290, 1000], [1700, -1900, 1010, 950], [1900, -2700, 1160, 1000], [1500, -3500, 880, 950], [1250, -4300, 620, 700]] },
        { op: "crest", path: [[-1900, 4300, 520, 750], [-1650, 3500, 980, 1000], [-1350, 2750, 1160, 950], [-1700, 2150, 800, 850], [-2050, 1450, 760, 850], [-1600, 750, 1130, 1000], [-1950, 50, 1190, 1000], [-1700, -650, 930, 950], [-1950, -1400, 1240, 1000], [-1700, -2250, 1050, 950], [-1950, -3000, 1120, 950], [-1500, -3700, 960, 950], [-950, -4400, 640, 700]] },
        { op: "crest", path: [[1950, -1050, 1100, 800], [2700, -700, 720, 750], [3500, -650, 260, 500]] }, { op: "crest", path: [[1850, 2900, 900, 800], [2700, 3150, 640, 700], [3400, 2750, 240, 500]] },
        { op: "crest", path: [[-1400, 2750, 1050, 850], [-2500, 2850, 760, 750], [-3300, 2700, 260, 500]] }, { op: "crest", path: [[-1950, -1400, 1050, 800], [-2650, -1900, 700, 750], [-3000, -2700, 330, 550]] },
        { op: "horn", x: 1930, z: -1020, h: 1430, r: 950, ribs: 5, turn: 20, pow: 1.5, foot: 0.45 }, { op: "horn", x: -1960, z: -1380, h: 1360, r: 850, ribs: 4, turn: 65, pow: 1.4, foot: 0.5 }, { op: "horn", x: -1370, z: 2760, h: 1300, r: 800, ribs: 5, turn: 5, pow: 1.5, foot: 0.5 },
        { op: "rough", scale: 420, amp: 70 },
        // hanging valleys, left high when the great ice went down; a pass over to the eastern sea; and an arm of the sea in the west
        { op: "trough", path: [[-2250, 1550, 560, 60], [-1750, 1700, 430, 110], [-1200, 1660, 326, 120], [-500, 1620, 300, 110]], wall: 1.1, foot: 140, out: 420, shelf: 40 },
        { op: "trough", path: [[2350, 2250, 540, 80], [1850, 2350, 420, 130], [1450, 2300, 340, 130], [800, 2250, 310, 110]], wall: 1.1, foot: 140, out: 400, shelf: 40 },
        { op: "trough", path: [[700, 50, 330, 170], [1500, -150, 372, 150], [2300, 100, 300, 170], [3100, 350, 60, 240], [3900, 500, -30, 330]], wall: 1.0, foot: 160, out: 460, shelf: 60 },
        { op: "trough", path: [[-3900, 300, -30, 420], [-3000, 150, -26, 280], [-2500, 550, -12, 150], [-2300, 850, 40, 90]], wall: 1.3, foot: 120, out: 480, shelf: 90 },
        // the fjord, and its bed on under the glacier
        { op: "trough", path: FJORD, wall: 1.8, foot: 110, out: 620, shelf: 90 },
        // gullies down its walls, and what has come down them; none where the waters fall, by the pass or where the animals are
        { op: "gully", path: FJORD, scale: 235, out: 520, deep: 66, from: 24, to: 560, fan: 30, clear: [[-1000, 1720, 260], [-520, 1640, 170], [1200, 2280, 200], [760, -20, 180], [-2500, 500, 200], [3500, 250, 260], [-190, 1230, 160]] },
        { op: "bands", step: 70, k: 0.12, above: 160 },
        { op: "rough", scale: 120, amp: 16 },
        // the gravel under the western hanging valley, where the hut stands
        { op: "plate", x: -230, z: 1400, r: 150, ease: 150, h: 4 }, { op: "plate", x: -220, z: 1680, r: 175, ease: 150, h: 4.4 }, { op: "plate", x: -210, z: 1960, r: 150, ease: 150, h: 4 },
        // where the three waters come down, sheer
        { op: "cut", path: [[-474, 1640, 6, 14], [-420, 1640, 5, 22]], wall: 14 }, { op: "cut", path: [[1172, 2280, 2, 18], [1090, 2280, -2, 28], [1010, 2280, -5, 34]], wall: 14 }, { op: "cut", path: [[742, -20, 2, 10], [690, -20, -2, 16], [640, -20, -5, 20]], wall: 14 },
        { op: "glacier", front: -1971.1, bulge: 30, deep: 14, path: [[-60, -1900, 34, 780], [-60, -2400, 68, 780], [-40, -2900, 150, 800], [-20, -3300, 262, 860], [0, -3700, 372, 900], [20, -4200, 440, 900], [0, -4900, 470, 800]] },
    ],
    rivers: [
        { id: "thread", name: "the Loose Thread's water", depth: 1.2, wall: 0.5, bank: 12, path: [[-1750, 1695, 428, 4], [-1200, 1655, 321, 6], [-800, 1640, 303, 6], [-535, 1640, 291, 7]] },
        { id: "gravel", name: "the Many Ways", depth: 1.1, wall: 6, bank: 30, path: [[-446, 1640, 6, 12], [-415, 1560, 4, 9], [-375, 1430, 2.8, 9], [-320, 1320, 1.6, 12], [-240, 1230, 0.6, 18], [-150, 1150, 0.2, 30]] },
        { id: "east", name: "the Shout's water", depth: 1.4, wall: 0.5, bank: 12, path: [[1900, 2335, 404, 5], [1600, 2305, 358, 7], [1400, 2290, 337, 8], [1221, 2280, 314, 10]] },
        { id: "pass", name: "the pass's water", depth: 1, wall: 0.5, bank: 10, path: [[1450, -140, 356, 3], [1050, -60, 344, 4], [782, -20, 318, 5]] },
    ],
    falls: [
        { id: "thread", name: "the Loose Thread", lip: [-530, 291, 1640], foot: [-448, 6, 1640], width: 12 },
        { id: "east", name: "the Shout", lip: [1217, 314, 2280], foot: [1130, 0, 2280], width: 20 },
        { id: "pass", name: "the Whisper", lip: [778, 318, -20], foot: [712, 0, -20], width: 8 },
    ],
    lakes: [{ id: "eye", name: "the Summer Eye", x: 260, z: -3000, level: 176, depth: 9, ring: [[0, 60], [60, 74], [120, 58], [180, 66], [240, 80], [300, 62]] }], isletsInLake: [],
    places: [{ key: "shingle", main: true, name: "Winterhark", x: -160, z: 1680, hdg: 1, len: 500, surf: "gravel", slope: 0, elev: 4.2 }],
    wind: { from: 352, spd: 3.6 },
    solids: [],
    // fog low on the fjord before sunrise, and the snow that blows off the horns
    mists: [
        { x: -60, z: -1250, y: 9, r: 420, h: 8, n: 5, size: 210, wide: 2.6, strength: 0.3, kind: 1 }, { x: -160, z: -300, y: 9, r: 420, h: 8, n: 5, size: 210, wide: 2.6, strength: 0.3, kind: 1 }, { x: 200, z: 700, y: 9, r: 420, h: 8, n: 5, size: 210, wide: 2.6, strength: 0.3, kind: 1 }, { x: 420, z: 1700, y: 9, r: 420, h: 8, n: 5, size: 210, wide: 2.6, strength: 0.3, kind: 1 }, { x: 330, z: 2700, y: 9, r: 420, h: 8, n: 5, size: 210, wide: 2.6, strength: 0.3, kind: 1 }, { x: -100, z: 3700, y: 9, r: 420, h: 8, n: 5, size: 210, wide: 2.6, strength: 0.3, kind: 1 },
        { x: 2150, z: -880, y: 1390, r: 200, h: 90, n: 8, size: 210, wide: 2.6, strength: 0.34, kind: 3 }, { x: -1740, z: -1240, y: 1320, r: 200, h: 90, n: 8, size: 210, wide: 2.6, strength: 0.34, kind: 3 }, { x: -1150, z: 2900, y: 1265, r: 200, h: 90, n: 8, size: 210, wide: 2.6, strength: 0.34, kind: 3 },
    ],
    woods: { slope: [0.62, 0.4], line: [-20, -10], giants: 0, palms: 0, glades: [], groves: [] },
    // the ice in the water (the Quest build's IceView): front: a row of `n` pieces `step` m apart along x, the first's middle at `at`; kinds: which; mid: how much taller in the middle; towers: broken ice behind its edge. bergs:
    // [kind, x, z, turned, scale], aground: they stand still. floes: n of them within r of (x, z), none in the lanes [x, z, bearing, length, half width]
    ice: {
        front: { at: [-740, -1927.2], step: 80, kinds: "acabacabcacbaacbab", mid: 1.62, towers: 170 },
        bergs: [["arch", 190, 520, 12, 1.15], ["table", 640, 2700, 74, 1.1], ["spire", -440, -560, 40, 1.2], ["rolled", 130, -250, 200, 1.1], ["table", 220, 3700, 21, 0.85], ["spire", -640, 4450, 150, 0.9], ["rolled", 730, 1720, 320, 0.8], ["spire", 480, 1060, 250, 0.75], ["table", 150, -1080, 110, 0.7], ["rolled", -540, -1250, 80, 0.9], ["rolled", -1050, 5200, 10, 1.15],
            ["table", -1300, 5000, 35, 1.6], ["table", -380, 5230, 120, 1.7], ["spire", -110, 4720, 80, 1.5], ["rolled", -880, 4720, 200, 1.3], ["table", 10, 4250, 155, 1.2], ["spire", -980, 4080, 10, 0.9], ["rolled", -330, 3480, 95, 0.8], ["table", 470, 3330, 60, 1], ["spire", -270, 2960, 300, 1.1], ["rolled", 160, 3020, 30, 0.7], ["spire", 850, 2330, 190, 1], ["rolled", 60, 2350, 140, 0.6], ["table", 790, 1290, 15, 0.9], ["spire", -570, -60, 310, 1], ["table", 50, -130, 50, 0.9], ["rolled", -640, -420, 170, 0.9], ["spire", 320, -620, 20, 0.9], ["table", -390, -800, 140, 0.8], ["rolled", -50, -660, 250, 0.6], ["spire", -590, -960, 75, 0.7], ["rolled", 390, -960, 220, 0.8], ["table", 430, -1330, 165, 0.7], ["spire", -60, -1440, 120, 0.6], ["rolled", 280, -1500, 45, 0.55], ["rolled", -340, -1540, 300, 0.6], ["spire", -650, -1530, 200, 0.6], ["rolled", 210, -1740, 10, 0.45], ["spire", 520, -1660, 260, 0.5], ["rolled", -470, -1730, 130, 0.45]],
        floes: [{ at: [-80, -1350], r: 640, n: 170 }, { at: [-60, -200], r: 580, n: 90 }, { at: [250, 1000], r: 560, n: 60 }, { at: [400, 2300], r: 560, n: 80 }, { at: [-100, 3800], r: 640, n: 80 }, { at: [-700, 4900], r: 700, n: 60 },
            // (brash: small bits, only to be looked at)
            { at: [-60, -1720], r: 660, n: 820, brash: true }, { at: [-120, -1000], r: 640, n: 420, brash: true }, { at: [0, 200], r: 600, n: 240, brash: true }, { at: [350, 2000], r: 600, n: 200, brash: true }, { at: [-200, 4000], r: 700, n: 160, brash: true }],
        calm: [0, 1700, 3900],   // no swell comes in here
        lanes: [[-160, 1680, 1, 3600, 60], [200, 1900, 4, 1700, 100], [190, 520, 12, 1100, 45]],
        hut: [-300, 1800, 94],   // the listener's: its door, and its horn to the glacier
        // it calves: now and then a stretch of the front comes down, never within `clear` m of the aircraft
        calve: { every: [150, 330], clear: 550 },
    },
    finds: [
        { id: "door", name: "The Thin Door", at: [190, 520], how: "gate", hdg: 12, w: 14, y: [3, 24], coins: 150, hint: "One of the bergs in the fjord has worn right through in the middle. It will not stand another summer.", text: "Blue on both sides and a drip down the neck. Behind you it says one word, very low, and goes on standing." },
        { id: "log", name: "The Listener's Log", at: [-300, 1800], how: "near", r: 190, agl: 70, coins: 80, hint: "Somebody has put up a red hut on the gravel and pointed a horn at the ice.", text: "A time, a bearing and a word on every line. 'Crack.' 'Groan.' 'Long groan.' In March, a whole page: 'Quiet. Quiet. Quiet. I have said good morning to it, in case it is that.'" },
        { id: "breath", name: "The Cold Breath", at: [-180, -1880], how: "near", r: 190, agl: 90, coins: 90, hint: "There are caves in the foot of the glacier's front, and the air that comes out of them is older than the hut.", text: "It smells of snow that fell on somebody's great-grandfather's great-grandfather. The water comes out of there already tired." },
        { id: "passenger", name: "The Slow Passenger", at: [-260, -3560], how: "near", r: 240, agl: 140, coins: 110, hint: "High on the ice, above the steep part, there is something with a wing.", text: "Forty years ago she came down whole at the top of the glacier, and everyone walked out. She has come two kilometres towards the sea since then, without fuel." },
        { id: "eye", name: "The Summer Eye", at: [260, -3000], how: "near", r: 200, agl: 160, coins: 70, hint: "On the back of the ice, where it is blue instead of white, something looks up.", text: "It opens in June and one night in August it is gone, all of it, down a hole no wider than a table. In the hut that night the horn sang for an hour." },
        { id: "thread", name: "The Loose Thread", at: [-470, 1640], how: "near", r: 220, agl: 360, coins: 60, hint: "Behind the gravel strip a stream comes out of a high valley and does not look where it is going.", text: "Three hundred metres in one go. On windy days it does not arrive at all, and the river below makes do with rain." },
        { id: "river", name: "The Other River", at: [0, -4050], how: "near", r: 700, agl: 420, night: true, coins: 120, hint: "Go up over the ice when it is dark, as high as the ice goes, and turn the lamp off.", text: "Green, and running the other way. The listener wrote about it only once: 'It makes no sound. I have checked with both ears.'" },
    ],
    complete: { coins: 600, text: "All seven. The last line in the log is in another hand: 'It answered. I have gone up to hear better. There is coffee.'" },
    props: [{ model: "aircraft_wreck", at: [-260, -3560], hdg: 200, y: -0.7 }],
    // room for the animals of the cold: a spit where seals can lie, a cliff of birds, a den above the hut, deep water for whales
    haunts: { spit: { at: [-190, 1230], r: 60, do: "rest" }, fell: { at: [-1000, 1720], r: 90, do: "rest" } }, trails: [], herds: [], perches: [],
    bare: [[-300, 1800, 26]],
    life: [
        { model: "gull_flying", n: 90, at: [880, 3000], r: 190, y: [30, 210], abs: true, move: "circle", ring: [25, 100], speed: 11, stir: 380, size: 1.3, tint: "#f2f4f4" },
        { model: "gull_flying", n: 30, at: [-300, -1700], r: 330, y: [15, 80], abs: true, move: "circle", ring: [20, 80], speed: 10, stir: 320, size: 1.2 },
        { model: "gull_flying", n: 16, at: [-170, 1280], r: 160, y: [8, 40], abs: true, move: "circle", ring: [18, 60], speed: 9, stir: 260 },
    ],
};

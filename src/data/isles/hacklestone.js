// Hacklestone: a stone table cut into ranks of grey blades, with canyons between them wide enough to fly. One island of the list in
// ../epic.js, whose header says what every field is; `rocks` are the blades, each a model of the headset game's (art/needle there), laid
// out with the canyons by art/scripts/epic/needles.mjs. (Drawn by world/needles.js.)
import { AVENUE, CUTS, GARDEN, PLATE, POOL, ROCKS, STAIR, STEPS, STREAM } from "./hacklestone-rocks.js";
// ledges cut into the canyons' walls, where the goats walk in strings: [x, z, along x, along z, height]
const LEDGES = [[704,566,-0.784,-0.62,175.9],[525,549,-1,-0.029,143.3],[-613,227,0.513,-0.859,143.4],[-387,216,0.535,0.845,134.1],[76,351,-0.999,0.043,137.6],[281,97,0.983,0.186,172.1],[182,-487,-0.988,-0.155,75],[633,-482,-0.995,-0.104,29],[1053,-422,-0.995,-0.095,98.4],[1445,-424,-0.672,-0.741,29.1]];
const LEDGE = ([x, z, ax, az, y]) => ({ op: "bench", even: 1, ease: 5, path: [[x - ax * 28, z - az * 28, y, 5], [x, z, y, 6], [x + ax * 28, z + az * 28, y, 5]] });
export default {
    key: "hacklestone", name: "Hacklestone", n: 1000, type: "tropical", look: "basin", whole: true,
    land: { turf: 1.75, sheer: 2.1, open: 0.75, knolls: 0.12, bed: 30 },
    blurb: "a comb of stone, teeth up, that somebody left lying in the sea",
    at: [-33000, 17500], R: 2700, top: 440, seed: 7019,
    relief: [
        { op: "coast", cap: 14, ring: [[0, 830, 0], [20, 860, 0], [40, 1010, 0], [60, 1330, 0], [78, 1640, 0], [95, 1960, 0], [112, 2180, 0], [128, 2140, 0], [142, 1760, 0], [156, 1180, 0], [170, 900, 0], [185, 850, 0], [205, 900, 0], [225, 1060, 0], [245, 1290, 0], [262, 1370, 0], [280, 1390, 0], [298, 1250, 0], [318, 1020, 0], [338, 870, 0]] },
        { op: "table", x: 0, z: 0, wall: 3.4, ring: [[0, 740, 178], [20, 775, 196], [40, 920, 184], [60, 1160, 166], [78, 1250, 160], [95, 1230, 158], [112, 1150, 166], [128, 1000, 178], [142, 890, 186], [156, 800, 180], [170, 770, 172], [185, 765, 176], [205, 810, 190], [225, 970, 198], [245, 1190, 186], [262, 1270, 170], [280, 1290, 168], [298, 1150, 186], [318, 930, 202], [338, 785, 190]] },
        { op: "rough", scale: 240, amp: 16 },
        PLATE, ...CUTS,
        { op: "bench", even: 1, ease: 13, path: STEPS },
        ...LEDGES.map(LEDGE),
    ],
    // a group kept on each ledge: [kind, how many, x, z, along x, along z]; the bushes on them, [model, x, z, size, yaw]
    keeps: [["goat",9,704,566,-0.784,-0.62],["goat",7,525,549,-1,-0.029],["goat",11,-613,227,0.513,-0.859],["goat",8,-387,216,0.535,0.845],["goat",10,76,351,-0.999,0.043],["goat",7,281,97,0.983,0.186],["goat",9,182,-487,-0.988,-0.155],["goat",8,633,-482,-0.995,-0.104],["goat",11,1053,-422,-0.995,-0.095],["goat",7,1445,-424,-0.672,-0.741]],
    logs: [["bush_berry",685,551,1.8,0.0],["bush_berry",-601,206,1.8,2.6],["bush_berry",52,352,1.8,5.2],["bush_berry",158,-491,1.8,1.6],["bush_berry",1029,-424,1.8,4.2]],
    rivers: [{ id: "teasel", name: "the Teasel", depth: 0.9, wall: 2.4, bank: 9, white: 1.2, path: STREAM }], falls: [],
    lakes: [{ id: "still", name: "the Still Pool", x: POOL[0], z: POOL[1], level: POOL[2] + 0.6, depth: 3.4, soft: true, ring: [[0, 15], [45, 18], [90, 24], [135, 17], [180, 15], [225, 19], [270, 25], [315, 17]] },
        // the pool of the sunken garden
        { id: "garden", name: "the Green Pool", x: GARDEN[0] - 12, z: GARDEN[1] + 6, level: GARDEN[3] + 2, depth: 6, soft: true, ring: [[0, 34], [50, 48], [95, 56], [140, 38], [185, 30], [230, 44], [280, 52], [325, 36]] },
        // and two pools on the court's lawn
        { id: "court_west", name: "the Goats' Water", x: 345, z: -30, level: 100.4, depth: 2.2, soft: true, ring: [[0, 24], [60, 34], [130, 20], [200, 30], [270, 18], [320, 28]] },
        { id: "court_east", name: "the Little Water", x: 472, z: 48, level: 100.4, depth: 2, soft: true, ring: [[0, 18], [70, 14], [140, 24], [210, 16], [290, 22]] }],
    isletsInLake: [],
    places: [
        { key: "heel", main: true, name: "Hacklestone", x: 1510, z: 890, hdg: 31, len: 560, surf: "grass", slope: 0, elev: 22 },
        { key: "loom", name: "The Weaver's Floor", x: 0, z: AVENUE, hdg: 90, len: 400, surf: "gravel", slope: 0, elev: 141, hidden: true, unmarked: true, R: 200 },
    ],
    wind: { from: 250, spd: 3.4 },
    solids: [], mists: [], rocks: ROCKS,
    tunnel: [30, 19],
    feet: { wall_long: [26, 12], wall_low: [18, 8.5], twin: [18, 13.5], spire: [12.5, 13] },
    woods: { slope: [0.62, 0.42], line: [260, 320], giants: 0, palms: 90, stars: 0.05, rims: { palm: 0.12, shrub: 0.4 }, oases: [[GARDEN[0], GARDEN[1], 74]], glades: [[442, -130, 258, 0.12], [1510, 890, 170], [POOL[0], POOL[1], 40], [-330, 300, 34], ...[-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map(k => [k * 120, AVENUE, 75])], groves: [] },
    finds: [
        { id: "warp", name: "The First Thread", at: [-330, 300], how: "run", within: 120, gates: [{ at: [-640, 302.1], hdg: 90, w: 30, y: [146, 236] }, { at: [-330, 300], hdg: 99, w: 30, y: [150, 214] }, { at: [120, 326], hdg: 90, w: 30, y: [140, 236] }, { at: [600, 348], hdg: 88, w: 30, y: [134, 232] }], coins: 160, hint: "South of the pool a lane runs the whole length of the comb, narrow, and with one tooth fallen across it. Go in at one end and don't come up before the other.", text: "In at one side of the cloth and out at the other. Behind you the grass in the lane lay combed flat, all one way, and slowly stood up again." },
        { id: "camp", name: "The Comb-maker's Ledge", at: [129, 85], how: "near", r: 90, agl: 70, coins: 80, hint: "Somebody lives on a flat stone in the middle, at the end of two rope bridges.", text: "A kettle, a bed roll and forty years of small bone combs, each with one tooth missing. They hang in rows, and the wind plays them a little. The latest is not finished." },
        { id: "still", name: "The Still Pool", at: [330, 228], how: "near", r: 75, below: 175, coins: 90, hint: "Where one lane widens, four great blades stand round something dark and round.", text: "No wind comes down here. The pool holds the four blades upside down, and a strip of sky between them exactly as wide as an aeroplane." },
        { id: "west", name: "The Sea Goes In", at: [-1000, -251], how: "gate", hdg: 74, w: 42, y: [2, 90], coins: 100, hint: "On the west side the sea has found its way in between two ranks. A boat could follow it, and so could a boat with wings.", text: "The walls go up on both sides and the swell comes along with you, quieter and quieter, until the water has forgotten that it was ever the sea." },
        { id: "loom", name: "The Weaver's Floor", at: [0, -8], how: "land", place: "loom", coins: 150, hint: "One lane is much wider than the others and quite flat. It looks swept.", text: "It is swept. There is a broom leaning on the northern wall, twice as tall as it needs to be, and it is worn on the left side." },
        { id: "teasel", name: "Down the Teasel", at: [250, -514.5], how: "run", within: 120, gates: [{ at: [-300, -535.5], hdg: 107, w: 40, y: [119, 220] }, { at: [250, -514.5], hdg: 97, w: 40, y: [68, 190] }, { at: [700, -511.8], hdg: 78, w: 40, y: [23, 130] }], coins: 130, hint: "In the north a stream has cut its own way down to the sea. It knows the road. Go with it.", text: "It starts as a wet line on the stone and ends as a river that has somewhere to be. All the way down it carried one white feather, and it was never ahead of you by more than a wing." },
        { id: "lamp", name: "The Tooth That Shines", at: [129, 85], how: "near", r: 400, agl: 260, night: true, coins: 120, hint: "Fly over the middle of the comb after dark.", text: "One small lamp, very low between the great black teeth. When you came round again it was hanging on the other bridge. Nobody was carrying it." },
    ],
    complete: { coins: 500, text: "All seven. On the ledge there is a new comb, and this one has all its teeth. Scratched along its back is a row of islands, and over the last of them the tooth of a much larger comb, standing by itself in the sea." },
    relics: [{ what: "stair", path: STAIR, wide: 2.6 }],
    // for the animals' developer: eagles round the great tooth in the court [430, -190] (its top about 360 m) and over the sea stacks; mountain goats on
    // the ledges of the court's wall (r 195 m round it) and of the sunken garden [-620, -130] (r 95 m, floor 52 m)
    // (goats in the open: on the floor of the round court and on the bare ground east)
    haunts: { court: { at: [470, -210], r: 70, do: "graze" }, court2: { at: [560, -90], r: 60, do: "graze" }, east: { at: [1500, 940], r: 70, do: "graze" } },
    herds: [{ species: "goat", n: 16, haunts: ["court", "court2"] }, { species: "goat", n: 14, haunts: ["east"] }],
    bare: [[718,577,8],[704,566,8],[690,555,8],[543,550,8],[525,549,8],[507,548,8],[-622,242,8],[-613,227,8],[-604,212,8],[-397,201,8],[-387,216,8],[-377,231,8],[94,350,8],[76,351,8],[58,352,8],[263,94,8],[281,97,8],[299,100,8],[200,-484,8],[182,-487,8],[164,-490,8],[651,-480,8],[633,-482,8],[615,-484,8],[1071,-420,8],[1053,-422,8],[1035,-424,8],[1457,-411,8],[1445,-424,8],[1433,-437,8]],
    props: [], life: [
        // eagles that ride the wind over the blades, large enough to be seen from the lanes
        { model: "eagle_soaring", n: 7, at: [1100, 500], r: 350, y: [120, 240], abs: true, move: "circle", ring: [60, 170], speed: 14, stir: 260, size: 5 }, { model: "eagle_soaring", n: 9, at: [440, -80], r: 60, y: [190, 370], abs: true, move: "circle", ring: [60, 150], speed: 14, stir: 280, size: 5 }, { model: "eagle_soaring", n: 6, at: [-1000, -250], r: 350, y: [60, 190], abs: true, move: "circle", ring: [50, 150], speed: 13, stir: 240, size: 5 },
        // fallen stones in a ring round the great tooth
        { model: "fallstone", n: 19, at: [440, -80], r: 58, move: "still", circle: true, size: 1 },
    ],
};

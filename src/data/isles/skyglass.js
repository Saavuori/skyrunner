// Skyglass: a plain of salt six kilometres wide under a film of water that shows the sky the other way up, a ring of coloured hills round
// it. One island of the list in ../epic.js, whose header says what every field is. `held`: not in the browser game yet.
export default {
    key: "skyglass", name: "Skyglass", n: 960, type: "atoll", held: true, whole: true,
    blurb: "a plain of salt with the sky lying on it",
    at: [-52000, -8000], R: 5200, top: 170, seed: 6311,
    relief: [
        { op: "coast", cap: 6, ring: [[0, 4500, 10], [24, 4620, 30], [48, 4380, 60], [70, 4260, 20], [95, 4480, 8], [118, 4650, 30], [140, 4520, 50], [165, 4300, 15], [188, 4180, 6], [210, 4360, 20], [235, 4600, 45], [258, 4680, 25], [280, 4500, 8], [304, 4320, 20], [328, 4280, 40]] },
        { op: "flat", level: 4, ring: [[0, 3080, 95], [24, 3140, 130], [48, 3000, 150], [70, 2920, 85], [95, 3050, 60], [118, 3160, 120], [140, 3090, 155], [165, 2960, 90], [188, 3150, 26], [210, 3020, 70], [235, 3080, 125], [258, 3170, 140], [280, 3090, 80], [304, 2950, 110], [328, 2980, 145]],
            knolls: [[-820, 540, 190, 46], [-560, 700, 70, 15], [1650, -1180, 55, 12]] },
    ],
    rivers: [], falls: [], lakes: [], isletsInLake: [],
    places: [
        { key: "salt", main: true, name: "Skyglass", x: 1750, z: 1450, hdg: 35, len: 800, surf: "dirt", slope: 0, elev: 4 },
    ],
    wind: { from: 200, spd: 1.6 },
    solids: [], mists: [],
    woods: { slope: [0.8, 0.5], line: [2, 4], giants: 0, palms: 0, green: [1, 0, 90000, 1], glades: [], groves: [] },
    finds: [
        { id: "knoll", name: "The Dry Isle", at: [-820, 540], how: "near", r: 260, agl: 120, coins: 60, hint: "One rock stands in the middle of the plain, with something tall and green on it.", text: "Cactuses, the oldest of them planted by nobody some nine hundred years ago. There are sea shells in the rock between them. It has been an island all along, only the sea has gone out for a while." },
        { id: "line", name: "Two Suns", at: [0, -400], how: "near", r: 900, agl: 25, coins: 80, hint: "Fly low over the wet side when the sun is low, and count.", text: "Half way across there is neither up nor down, only two skies with a thin line between them. A pilot who was asked later which one he had been in said: the upper, mostly." },
        { id: "clock", name: "The Long Shadow", at: [1650, -1180], how: "near", r: 220, agl: 90, coins: 60, hint: "In the north-east a small rock has a ring drawn round it, much too large for it.", text: "Twelve heaps of salt in a circle, three hundred paces across, and the rock's shadow for a hand. It is eleven minutes slow. It has been so for as long as it has been a clock." },
        { id: "bed", name: "Someone's Bed", at: [-2250, -1500], how: "near", r: 220, agl: 90, coins: 70, hint: "On the north-west side somebody has cut blocks out of the salt and put them up again.", text: "A bed, a table and a chair, all of salt. On the table a book of blank pages, and on the first of them, in a hand that keeps lighthouses: 'No, I have not.'" },
        { id: "flock", name: "The Other Leg", at: [-1500, 2050], how: "near", r: 340, agl: 200, coins: 50, hint: "Along the south-west shore of the plain something pink is standing on its own reflection.", text: "Flamingos. Here each of them has a second one, to stand on. It seems to have settled the question of direction." },
        { id: "stars", name: "The Lower Stars", at: [0, 0], how: "near", r: 1500, agl: 220, night: true, coins: 110, hint: "Come back in the dark, when there is no wind.", text: "Somewhere under the wheels, very far down, a light moved from west to east. By the time you had found the switch for your own, it had put its own out." },
    ],
    complete: { coins: 400, text: "All six. Beneath the blank pages lies a chart of these islands. It has every one of them on it, and a pencil line that joins them, and at the end of it a small drawing of a hut with its lamp on." },
    props: [],
    life: [
        // (still: things that never move, made by the headset game itself; line: each so far from the one before)
        { model: "cactus", n: 90, at: [-820, 540], r: 150, move: "still", size: 1.5 }, { model: "cactus", n: 9, at: [-560, 700], r: 45, move: "still", size: 0.8 },
        { model: "salt_ring", n: 1, at: [1650, -1180], r: 1, move: "still" }, { model: "salt_room", n: 1, at: [-2250, -1500], r: 1, move: "still" },
        { model: "flamingo", n: 44, at: [-1500, 2050], r: 210, move: "stand", where: "open" },
        { model: "flamingo", n: 14, at: [-900, 2250], r: 90, move: "stand", where: "open" },
    ],
};

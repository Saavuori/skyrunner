// Stillwater: a ring of pale reef and sandbanks round a lagoon, one deep round hole in it, and green mushrooms of rock standing in the
// shallows. One island of the list in ../epic.js, whose header says what every field is.
const islet = (id, kind, x, z, r, turn) => ({ id, cell: 2.4, rough: 0.55, melt: 3, islet: { at: [x, z], r, turn, kind } });
export default {
    key: "stillwater", name: "Stillwater", n: 940, type: "atoll", whole: true,
    blurb: "a pale ring in the sea with one round dark eye",
    at: [-4000, 29000], R: 4200, top: 80, seed: 6101,
    relief: [
        { op: "atoll", deep: 4.2, bank: [430, 210], hole: [420, -260, 160], lane: [700, 900, 60, 1500, 90],
            ring: [[0, 3180, -1.2], [16, 3260, 1.9], [31, 3300, 2.3], [46, 3220, 0.4], [58, 3120, -1.6], [72, 3150, -1.5], [86, 3280, 1.6], [101, 3360, 2.6], [118, 3340, 2.2], [130, 3320, 2.1], [143, 3300, 2.2], [158, 3260, 0.6], [171, 3190, -1.7], [184, 3080, -1.4], [198, 3060, 1.8], [212, 3150, 2.4], [226, 3270, 0.2], [240, 3340, -1.5], [255, 3360, -0.6], [268, 3290, 1.7], [283, 3220, 2.2], [297, 3160, -0.4], [312, 3080, -1.8], [326, 3060, -1.3], [343, 3100, 1.2]] },
        { op: "isles", at: [[-1450, 500, 390, 84], [-2060, -470, 175, 58], [-1980, 1520, 165, 52], [-1120, 1790, 205, 66], [-820, -1580, 175, 56]] },
    ],
    rivers: [], falls: [],
    lakes: [{ id: "closed", name: "the Closed Lake", x: -1450, z: 500, level: 9, depth: 8.4, ring: [[0, 128], [50, 140], [100, 118], [150, 132], [200, 146], [250, 124], [300, 136]] }], isletsInLake: [],
    places: [{ key: "bank", main: true, name: "Stillwater", x: 2198, z: 1845, hdg: 40, len: 500, surf: "dirt", slope: 0, elev: 2.1 }],
    wind: { from: 110, spd: 3 },
    solids: [
        islet("i00", 2, -640, -900, 33, 12), islet("i01", 0, -560, -985, 29, 140), islet("i02", 2, -1622, 1377, 42, 350), islet("i03", 3, 1935, -630, 20, 75),
        islet("i04", 4, 1465, -1381, 39, 45), islet("i05", 5, 876, -1718, 32, 60), islet("i06", 0, 1544, -985, 16, 140), islet("i07", 1, 825, -1275, 32, 10),
        islet("i08", 2, -564, 1961, 16, 45), islet("i09", 3, -946, -586, 35, 5), islet("i10", 4, -368, 2091, 17, 65), islet("i11", 5, -37, 2106, 30, 150),
        islet("i12", 0, -1680, -633, 34, 50), islet("i13", 1, 1669, -409, 33, 240), islet("i14", 2, 1515, -241, 23, 280), islet("i15", 3, -1516, -1014, 19, 315),
        islet("i16", 4, -1588, 1606, 17, 120), islet("i17", 5, -1412, -243, 41, 15), islet("i18", 0, -608, -411, 45, 25), islet("i19", 1, -1155, -424, 33, 180),
        islet("i20", 2, -1203, -1223, 39, 265), islet("i21", 3, -571, -90, 43, 30), islet("i22", 4, 80, 1947, 28, 260), islet("i23", 5, 735, -1163, 18, 140),
        islet("i24", 0, -1696, -1118, 16, 15), islet("i25", 1, -1890, 1134, 16, 120), islet("i26", 2, 1734, -643, 21, 245), islet("i27", 3, 337, -1662, 21, 235),
        islet("i28", 4, -840, -124, 23, 290), islet("i29", 5, -1366, -769, 39, 195), islet("i30", 0, 2088, -665, 33, 95), islet("i31", 1, 1710, -221, 36, 120),
    ],
    mists: [],
    // the floor under the clear water (data/reef.js; drawn only): coral everywhere it has its depth, a garden round the hole, the
    // landing lane kept, and sand left open where the life of the sea wants to be seen: [x, z, r, how bare (1: all)]
    reef: {
        hole: [420, -260, 160], lane: [700, 900, 60, 1500, 90],
        bare: [[2000, 1440, 140, 0.85], [2100, -850, 220, 0.85], [-300, 1100, 250, 0.85], [2150, -900, 150], [1970, 1660, 120],
            [2250, 1230, 100], [1500, 1850, 120], [600, -2200, 120], [-2300, 600, 120], [-200, 2500, 120], [-800, -2900, 40]],
    },
    woods: { slope: [0.62, 0.4], line: [200, 300], giants: 0, palms: 560, glades: [], groves: [] },
    finds: [
        { id: "eye", name: "The Round Dark", at: [420, -260], how: "near", r: 190, agl: 260, coins: 60, hint: "From high up the reef has a pupil. Cross it low, and look straight down.", text: "Three hundred and twenty metres across, as if somebody had used a compass. Of the line they let down to find the bottom, the last metre came up dry." },
        { id: "closed", name: "The Closed Lake", at: [-1450, 500], how: "near", r: 210, agl: 180, night: true, coins: 100, hint: "The tallest isle has a lake in it, and no way in for a boat. Come back when it is dark.", text: "Jellyfish, some thousands of them, going round with their lamps lit. Nothing has troubled them for so long that they have forgotten how to sting." },
        { id: "needle", name: "The Hat Brims", at: [-600, -942], how: "gate", hdg: 133, w: 26, y: [2, 34], coins: 140, hint: "In the north-west two of the green mushrooms stand so close that their hats nearly touch.", text: "The sea has been eating at their feet from both sides. The birds go through in pairs, and so, it turns out, does one aeroplane at a time." },
        { id: "wreck", name: "The Good Landing", at: [-2262, -1900], how: "near", r: 230, agl: 130, coins: 70, hint: "On the north-west side something with wings has been sitting on the sand for a long time.", text: "She came down without a scratch, on the only bank for a mile, at the top of the highest tide of the year. They waited for the next one. It was four centimetres short." },
        { id: "low", name: "The Low Light", at: [-1040, 2590], how: "near", r: 240, agl: 150, coins: 70, hint: "There is a lighthouse on the south side of the ring, where no ship has any business.", text: "The visitors' book has eleven names in it, all in one hand. The lamp is clean." },
        { id: "schooner", name: "Low Water", at: [-800, -2900], how: "near", r: 230, agl: 130, coins: 70, hint: "On the north side of the reef something with ribs lies where the water is thinnest.", text: "A schooner, sat down on the flat with her masts gone. Somebody has been back since for everything that unscrews." },
        { id: "spots", name: "The Old Spotted One", at: [420, -260], how: "see", species: "whaleshark", coins: 120, hint: "The Round Dark is not empty. Wait over it: something in there comes up for air it does not need.", text: "A whale shark, eleven metres of her, going round the rim with her mouth open. The pale spots are in rows, and no two of her kind have the same." },
        { id: "tracks", name: "The Night Shift", at: [2960, -270], how: "near", r: 240, agl: 90, coins: 50, hint: "Fly low along the eastern bank. Something heavy comes up out of the water there, and goes back.", text: "Turtles. The tracks go up, stop at a hollow, and come down beside themselves. A hundred years old, some of them, and still nobody has seen one arrive." },
    ],
    complete: { coins: 400, text: "All eight. In the Low Light's book, under the eleventh name: 'Went east with the dry season, to where the sand walks and the rain stays. Back when the lamp needs me.'" },
    // (water: lamps that swim: the closed lake's jellyfish)
    glow: [{ x: -1450, z: 500, r: 118, n: 170, water: true }],
    props: [
        { model: "aircraft_wreck", at: [-2262, -1900], hdg: 128, y: 0.2 },
        { model: "lighthouse", at: [-1040, 2590], hdg: 20 },
        { model: "shipwreck", at: [-800, -2900], hdg: 108, y: -0.6 },
    ],
    life: [
        { model: "gull_flying", n: 34, at: [-1900, -900], r: 420, y: [25, 90], abs: true, move: "circle", ring: [25, 90], speed: 10, stir: 320, size: 1.1 },
        { model: "gull_flying", n: 26, at: [-1500, 1500], r: 380, y: [22, 80], abs: true, move: "circle", ring: [20, 80], speed: 10, stir: 320, size: 1.1 },
        { model: "gull_flying", n: 18, at: [2750, 900], r: 260, y: [8, 40], abs: true, move: "circle", ring: [18, 60], speed: 9, stir: 260 },
        // (white terns resting on the sand between the runway and the lagoon: up as an aircraft comes by, src/life/flocks.js)
        // (one towards each end of the strip: whichever way one takes off, a flock goes up ahead on the lagoon's side)
        { model: "gull_flying", n: 45, at: [2063, 1899], r: 28, move: "flush", roost: [0, 0.1], y: [6, 30], ring: [18, 70], speed: 11, wake: 110, stay: 25, size: 2, tint: "#ffffff" },
        { model: "gull_flying", n: 45, at: [2226, 1702], r: 28, move: "flush", roost: [0, 0.1], y: [6, 30], ring: [18, 70], speed: 11, wake: 110, stay: 25, size: 2, tint: "#ffffff" },
        { model: "crab", n: 16, at: [2330, 1980], r: 170, move: "crawl", where: "beach", size: 1.2 },
    ],
};

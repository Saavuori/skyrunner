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
//   relief       the ground, built up in order (world/epic.js OPS says what each does):
//     coast      ring [bearing, shore radius, cliff height]: the shelf under the sea, the beach, the coastal lowland
//     crown      ring [bearing, radius, height] round (x, z): a caldera's rim, down to the shore outside and to
//                `floor` inside, `inner` m wide
//     horn       a sharp peak h m high, standing r m out from its middle, with `ribs` ridges; it meets the ground it stands
//                on at `foot` of its height (0.3 unless given)
//     flutes     gullies running down from (x, z), about n round the circle, `amp` m deep
//     rough      crests and hollows `scale` m apart, `amp` m high, more of them the higher the ground
//     bands      level beds of hard rock, a cliff every `step` m of height, `k` of the way to true steps
//     hollow     a hanging valley or bowl: the ground cut down to `floor` within r m of (x, z), walls rising `wall`
//                m a metre beyond
//     stack      a rock pillar h m high and r m across
//     fin        path [x, z, height, half width]: a wall of rock, sheer on both sides, on land or in the sea
//     pillars    a field of such pillars, one at most every `cell` m within r of (x, z), sizes between the pairs given
//     table      ring [bearing, radius, height]: a plateau with a sheer edge, `wall` m a metre, over a scree slope
//     ridge      path [x, z, height, half width]: a crest along it
//     cut        path [x, z, floor, half width]: a canyon or a sea channel, walls rising `wall` m a metre
//     plate      the ground brought to `h` within r m, eased out over `ease` m
//   rivers       path [x, z, water level, half width]: the bed `depth` deep, the banks rising `wall` m a metre
//   falls        a sheet of water from `lip` [x, y, z] to the pool at `foot`, `width` m wide
//   lakes        a water level inside a ring [bearing, radius] round (x, z), `depth` m deep in the middle
//   places       the strips: `main` is the island's own (its place on the map and the one deliveries go to); others
//                are places of their own. oneWay: 1 or -1: only ever landed on along (1) or against (-1) its heading,
//                because of the ground at the far end, and taken off from the other way
//   solids       rock that no height field can hold (arches, roofs, overhangs): each becomes chains of balls (world/epic.js
//                partsOf: chain, vault, ledge), and the mesh and the collision are both made from those
//   woods        what grows: slope [full, none]: the ground's normal (its up part) at which the forest is whole and gone;
//                line [full, none]: the same by height (m); glades [x, z, r]: open ground; giants: the share of trees that
//                stand out over the canopy; palms: how far inland (m) the shore's palms go; groves [x, z, r, giants]
//   finds        the hidden things: see src/finds.js; props: what stands about; glow: plants that shine at night (trees: true: up in the crowns)
//   mists, bare  mist cards; ground trodden bare
//   life         the animals: see world/wildlife.js
export const VERSION = 1;

// how near the aircraft must be (m) before an island is built, and how far off it is let go
export const BUILD = { near: 34000, drop: 42000 };

export const ISLES = [
    {
        key: "veilcrown", name: "Veilcrown", n: 900, type: "volcanic",
        blurb: "a drowned crater ringed by thousand-metre walls, a jungle lake inside and one way in",
        at: [17500, -5500], R: 5200, top: 1480, seed: 4107,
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
        woods: { slope: [0.8, 0.6], line: [860, 1180], giants: 0.085, palms: 130, glades: [[1475, -498, 150], [760, 700, 46], [100, -1250, 150], [905, 2525, 98], [-3500, 1100, 170], [-1900, 2505, 16], [60, -330, 118]], groves: [[330, 1010, 330, 0.2], [100, -1250, 330, 0.24], [-2900, 1200, 420, 0.12], [900, -900, 260, 0.12]] },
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
        complete: { coins: 600, text: "All twelve. The last page of Camp Nine's log has a bearing on it, east-south-east, and one word: 'Singing.'" },
        // what stands about (world/epicfinds.js): [model, x, z, heading, more]; y is up from the ground; pack: a model of
        // the pack (assets/epic/props.glb), else one of assets/env
        props: [
            { pack: "tent", at: [751, 690], hdg: 40, s: 1.9 }, { pack: "tent", at: [768, 685], hdg: 300, s: 1.7 }, { pack: "tent", at: [777, 703], hdg: 250, s: 1.9 }, { pack: "campfire_ring", at: [762, 699], hdg: 0, s: 1.3 }, { pack: "picnic_table", at: [756, 708], hdg: 20, s: 1.15 },
            { pack: "crates_stack", at: [742, 702], hdg: 15, s: 1.3 }, { pack: "crate_wood", at: [745, 709], hdg: 70, s: 1.2 }, { pack: "oil_drum_rusty", at: [739, 706], hdg: 0 }, { pack: "oil_drum_rusty", at: [740.4, 707.6], hdg: 80 }, { pack: "jerry_can", at: [764, 710], hdg: 30 }, { pack: "firewood_stack", at: [772, 712], hdg: 100 }, { pack: "signpost", at: [735, 684], hdg: 300, s: 1.2 }, { pack: "rowboat", at: [716, 636], hdg: 330 }, { pack: "backpack", at: [759, 694], hdg: 10 },
            { model: "aircraft_wreck", at: [-1900, 2505], y: 17, hdg: 205, tilt: [14, 9], s: 1 },
            { model: "lighthouse", at: [-3700, 2860], y: -0.4, hdg: 250, s: 1.25 }, { model: "shipwreck", at: [-905, 3560], y: 0, sea: true, hdg: 215, s: 1 },
        ],
        // ground trodden bare: [x, z, r]
        bare: [[760, 700, 17], [60, -330, 19]],
        // the lights of the grove: plants that glow after dark
        glow: [{ x: 100, z: -1250, r: 165, n: 420 }, { x: 100, z: -1250, r: 420, n: 700, trees: true }],
        // the animals: model (of the pack), how many, where [x, z], over what radius r, and how they move (world/wildlife.js):
        //   circle  birds going round at height y (over the ground, or over the water by abs: true), each on its own ring;
        //           stir: they scatter up and out as an aircraft comes near
        //   swim, stand, crawl, flutter
        //   creature  a large animal made elsewhere: shown only when its model is in the assets' manifest
        life: [
            { model: "gull_flying", n: 320, at: [-160, -3930], r: 330, y: [24, 200], abs: true, move: "circle", ring: [25, 130], speed: 11, stir: 420, size: 3, tint: "#f4f4f0" },
            { model: "gull_flying", n: 26, at: [-3950, 1000], r: 260, y: [14, 60], abs: true, move: "circle", ring: [20, 70], speed: 10, stir: 300, size: 1.3 },
            { model: "gull_flying", n: 30, at: [3900, 3330], r: 200, y: [100, 170], abs: true, move: "circle", ring: [25, 80], speed: 10, stir: 300, size: 1.3 },
            { model: "eagle_soaring", n: 3, at: [-1500, 420], r: 260, y: [560, 700], abs: true, move: "circle", ring: [90, 180], speed: 13, size: 1.7 },
            { model: "eagle_soaring", n: 2, at: [2300, -900], r: 300, y: [900, 1100], abs: true, move: "circle", ring: [120, 220], speed: 13, size: 1.7 },
            { model: "songbird", n: 60, at: [330, 1010], r: 420, y: [30, 62], move: "circle", ring: [8, 40], speed: 8, stir: 220, size: 2.4, tint: "#f0d050" },
            { model: "songbird", n: 40, at: [-2300, 700], r: 330, y: [40, 90], move: "circle", ring: [10, 50], speed: 9, stir: 220, size: 2.6, tint: "#e05038" },
            { model: "heron", n: 12, at: [190, -80], r: 1000, move: "stand", where: "shore", size: 1.15 }, { model: "heron", n: 6, at: [2350, -2780], r: 280, move: "stand", where: "shore", size: 1.15 },
            { model: "duck", n: 26, at: [640, 330], r: 160, move: "swim", speed: 0.35, size: 1.3 }, { model: "duck", n: 14, at: [2350, -2780], r: 120, move: "swim", speed: 0.3, size: 1.3 },
            { model: "deer_grazing", n: 11, at: [1080, -40], r: 330, move: "stand", where: "open", size: 1.05 }, { model: "deer_standing", n: 5, at: [1040, -60], r: 330, move: "stand", where: "open", size: 1.05 },
            { model: "deer_grazing", n: 7, at: [-3480, 1080], r: 150, move: "stand", where: "open", size: 1.05 },
            { model: "butterfly_a", n: 50, at: [905, 2525], r: 80, y: [0.5, 3.5], move: "flutter", size: 1.6 }, { model: "butterfly_b", n: 40, at: [760, 700], r: 45, y: [0.5, 3], move: "flutter", size: 1.6 }, { model: "butterfly_b", n: 40, at: [1440, -430], r: 90, y: [0.5, 3], move: "flutter", size: 1.6 },
            { model: "crab", n: 24, at: [-3860, 1060], r: 120, move: "crawl", where: "beach", size: 1.4 }, { model: "seal_on_rock", n: 5, at: [-3700, 2860], r: 130, move: "stand", where: "beach", size: 1.1 },
            { creature: "longneck", n: 5, at: [820, 420], r: 190, move: "wade", hours: [4.5, 7.5], size: 1 },
        ],

    },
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
    high: { far: 7000, farCells: 256, cells: 32, split: 1.25, ease: 5500, leaf: 176, relief: 1024, light: 384, trees: { imp: 5200, full: 700, thin: 0.42, mesh: 230, density: 1 }, workers: 3, perFrame: 3, mirror: 16, mist: 1, sheets: 3, triplanar: true },
    balanced: { far: 5000, farCells: 128, cells: 32, split: 1.05, ease: 7000, leaf: 176, relief: 512, light: 192, trees: { imp: 2400, full: 350, thin: 0.4, mesh: 110, density: 0.6 }, workers: 2, perFrame: 1, mirror: 7, mist: 0.5, sheets: 2, triplanar: false },
};

// ---------- content: what some authored islands look like in the browser game ----------
// Plain data, no logic. src/data/epic.js and src/data/isles/ say what an island IS (its ground, water, strips, secrets), and the headset game
// shares them; this says only how the browser draws the ones that are not green. By the island's key:
//   ground   the skin over the ground's own material (world/isleskin.js): kind, and its colours (sRGB)
//              dune   sand everywhere but on the green side (woods.green)
//              salt   a plain of salt within r m of the middle, a film of water over the part of it that is wet; dry hills round it
//              ash    young lava black, ash over `from` m (up to `to`), black beaches; olive: one of green sand [x, z, r]
//              ice    the glacier, snow over `from` m (up to `to`), dark rock, thin brown turf
//              dry    the ground's own light and dark in other colours: grass, rock
//   tufts    the grass that stands on it: 0 none; { to: m }: only under that height; else as on any island
//   water    its lakes' own colours, as shown: over the shallows and in the deep
//   mirror   a sheet of water over a flat of salt (render/saltmirror.js)
//   strip    the ground's colour round its strips (0 to 255), for the runway's edges
//   near     how near the aircraft must be (m) before the island is built, where it is less than src/data/epic.js BUILD says (so that
//            what cannot be reached for a while costs nothing at Home Key)
//   map      its colours on the chart (0 to 255): low and high, from and to which height (m); rock: on steep ground; green: where plants grow at all
//   mark     how the maps and the start list show it: hood, the neighbourhood its name is grouped under on the map; say, a line of what there is to see (never the name of a hidden thing), and sign, our
//            own small drawing: [colour, SVG path, and for a line its width], in a box from -16 to 16 round the middle. Every island has one.
//   props, relics   more of what src/data/epic.js props and relics are: the things its secrets speak of
// Bump VERSION when any of it changes.
export const VERSION = 4;

// How the big islands look from far off (world/epicland.js). The browser game's own: the headset game does not copy it.
//   haze     how much of the haze lies between the eye and an island far off (1: all of it, as for the sea and the sky)
//   from, to the distance (m) over which that comes in: nothing nearer than `from` is changed
//   foot, low the island's lowest `foot` m keep `low` of the haze, so that it stands in the mist over the water
//   clear    the haze's density (world/daytime.js: the weather's, with rain) up to which all this is so, and at which none of it is
//   fade     shares of the camera's reach over which an island goes wholly into the haze, so that none is cut by it
//   thin     in clear weather, the share of the haze taken off an island's dark ground in the middle distance: [at its foot,
//            from `peak` m up]; pale: that share for pale sand and snow, which would else be a flat white smear; warm: what
//            sand's light is multiplied by there; band: it all comes in from [0] to [1] m off and is gone again from [2] to
//            [3], well inside where an island first comes out of the haze
//   white    far off, nothing on an island is brighter than this many times the sky low in its direction (white sand and rock)
export const FAR = { haze: 0.55, from: 5000, to: 17000, foot: 160, low: 0.92, clear: [0.00009, 0.000115], fade: [0.84, 0.98], white: 0.92, thin: [0.15, 0.33], peak: 500, pale: 0.5, warm: [1, 0.93, 0.82], band: [2000, 4000, 15000, 25000] };

// A low island that would hardly be told from the sea has a bank of cloud standing over it, in fair and clear weather only:
// VIEW's `bank`: n cards within r m of the middle, their middles at y m over the sea, give or take h; each's size (m) and how
// wide against high; strength: how thick. Its underside is flat, at `base` m, and lit warm by the white ground under it
// (tint, sRGB). near: m off the island's shore under which it is gone and over which it is whole
export const BANK = { near: [3500, 10000], tint: "#ffd8a6", shade: 0.66 };

// runway: what the island's unpaved strip is laid in (world/stripskin.js): the ground, its patches, its stones (how thick, 0 to 1),
// the ruts the wheels wear, and edge "coral" for lumps of coral along it
export const VIEW = {
    choir: { runway: { base: "#5f7232", patch: "#8a8548", stone: "#a89c7c", rut: "#8a6b47", stones: 0.2 }, mark: { hood: "Green giants", say: "monkeys and dolphins", sign: [["#ffc935", "M-12 -4h4.5v16h-4.5zM-5 -13h4.5v25h-4.5zM2 -7h4.5v19h-4.5zM9 -11h4.5v23h-4.5z"]] } },
    veilcrown: { runway: { base: "#56702c", patch: "#7d8440", stone: "#9b9276", rut: "#7d5f3f", stones: 0.2 }, mark: { hood: "Green giants", say: "great falls, deer, birds", sign: [["#ffc935", "M-16 12L-10 -12L-4 -4V12zM16 12L10 -12L4 -4V12z"], ["#7fe0ff", "M-2 -7h4v19h-4z"]] } },
    blank: { runway: { base: "#6d7434", patch: "#99894a", stone: "#a99a78", rut: "#8d6943", stones: 0.2 }, mark: { hood: "Green giants", say: "long-necks and great herds", sign: [["#ffc935", "M-17 4L-9 0L-3 -3H3L5 -9L8 -15L13 -16L17 -13L16 -11H11L9 -5V3L7 12H3V5H-3L-4 12H-8V4L-12 6z"]] } },
    stillwater: { runway: { base: "#b39a74", patch: "#cbb690", stone: "#eee5d1", rut: "#86704f", stones: 0.7, edge: "coral" }, mark: { hood: "Sand and shallows", say: "rays and turtles", sign: [["#ffc935", "M-13 0a13 12 0 1 0 26 0a13 12 0 1 0 -26 0z", 4], ["#7fe0ff", "M-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0z"]] }, tufts: 0, map: { low: [239, 226, 184], high: [104, 158, 92], from: 3, to: 14 }, strip: [214, 192, 148] },
    palesand: {
        runway: { base: "#a48a62", patch: "#bda577", stone: "#7a6647", rut: "#735c3c", stones: 0.25 },
        bank: { n: 60, r: 5200, y: 950, h: 160, size: 1700, wide: 2.6, strength: 0.9, base: 720 },
        mark: { hood: "Sand and shallows", say: "dunes and flamingos", sign: [["#c79a46", "M-16 3L-6 -10L0 -3L8 -12L16 3z"], ["#ffc935", "M-16 13L-6 0L0 7L8 -2L16 13z"]] },
        ground: { kind: "dune", sand: "#cfb78c", shade: "#b89569", rose: "#c28a6c", lee: "#a8654c", ship: [-652, 735], tracks: [[1550, 3550, 900, 3100], [900, 3100, -150, 3150], [-1500, 100, -450, 180], [-600, 900, -1500, 1700]] }, water: { shallow: [0.28, 0.86, 0.76], deep: [0.015, 0.36, 0.42] }, map: { low: [244, 236, 216], high: [255, 250, 236], from: 3, to: 45, green: true }, tufts: 0, strip: [226, 214, 188],
    },
    skyglass: {
        runway: { base: "#b9b4a8", patch: "#d2cec4", stone: "#8f877a", rut: "#8b8172", stones: 0.35 },
        bank: { n: 54, r: 4800, y: 950, h: 160, size: 1700, wide: 2.6, strength: 0.9, base: 720 },
        mark: { hood: "Sand and shallows", say: "flamingos on salt", sign: [["#ffc935", "M-7 -6a7 7 0 1 0 14 0a7 7 0 1 0 -14 0z"], ["#f4f1e8", "M-16 4H16", 2], ["#c79a46", "M-7 10.5a7 3.5 0 1 0 14 0a7 3.5 0 1 0 -14 0z"]] },
        // (the mirror: the flat within r of the middle lies under water where its lobes rise over `from`, none within dry's r of the
        // strip; level: the water's height; pools: of brine, [x, z, half length, half width, turn (radians), colour as shown])
        mirror: { level: 4.05, r: 3380, hills: [[0.6, 0.5, 0.34], [0.58, 0.48, 0.36]], from: 0.28, dry: [1750, 1450, 340], pools: [
            [-2500, -900, 420, 190, 1.9, [0.95, 0.24, 0.4]], [-2750, -250, 300, 150, 1.5, [0.12, 0.66, 0.45]], [-2300, -1650, 260, 130, 2.3, [0.95, 0.6, 0.62]],
            [-1100, -2720, 380, 170, 0.35, [0.12, 0.66, 0.45]], [-350, -2800, 300, 140, 0.05, [0.95, 0.24, 0.4]], [2450, -1250, 330, 160, 1.1, [0.95, 0.24, 0.4]], [2050, -1900, 300, 150, 0.7, [0.36, 0.7, 0.55]],
            [2750, 250, 260, 120, 1.55, [0.95, 0.62, 0.45]]] },
        ground: { kind: "salt", r: 3060, salt: "#d2cfc8", crust: "#ab9f8c", grass: "#8f7a55", rock: "#8a7358", dry: [1750, 1450, 620] }, map: { low: [250, 250, 248], high: [176, 146, 108], from: 5, to: 40 }, tufts: 0, strip: [226, 221, 210],
    },
    highshade: {
        runway: { base: "#8c5134", patch: "#a26a43", stone: "#c9a77a", rut: "#6e3b24", stones: 0.3 },
        mark: { hood: "Stone country", say: "gorges and umbrella trees", sign: [["#ffc935", "M-15 -2a15 11 0 0 1 30 0zM-2 -2h4v15h-4z"]] },
        // (its river and pools are muddy: brown-green in the shallows, so that they are told from the grass and hide what wades in them)
        water: { shallow: [0.38, 0.31, 0.17], deep: [0.07, 0.11, 0.07], murk: true },
        ground: { kind: "dry", grass: "#b59a58", rock: "#b59372", beds: [[52, "#cfae82"], [5, "#a5603f"], [3, "#c99461"], [6, "#96543a"], [4, "#d6bd97"], [31, "#bd8655"], [2.5, "#7f5a60"], [47, "#a96842"], [6, "#c49260"], [3, "#dcc49c"], [8, "#8f5b41"], [4, "#c99a6a"], [23, "#b5774c"], [58, "#c39a6e"], [5, "#9d5a3c"], [3, "#d2b48c"], [7, "#a86b47"]] }, map: { low: [214, 196, 146], high: [128, 146, 88], from: 60, to: 260, rock: [206, 198, 180] }, strip: [158, 140, 96],
    },
    emberhorn: {
        runway: { base: "#34302f", patch: "#4a4442", stone: "#6b5f5a", rut: "#1d1a1a", stones: 0.5 },
        mark: { hood: "Fire and ice", say: "lava and seabirds", sign: [["#ffc935", "M-15 12L-4 -4H4L15 12z"], ["#ff8a5a", "M-7 -9a4 4 0 1 0 8 0a4 4 0 1 0 -8 0zM-1 -12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0zM5 -7a3 3 0 1 0 6 0a3 3 0 1 0 -6 0z"]] },
        near: 30000, map: { low: [92, 140, 78], high: [70, 62, 60], from: 260, to: 700, rock: [84, 76, 72] },
        ground: { kind: "ash", from: 430, to: 760, olive: [-3045, -1485, 190],
            // (vents: [x, z, how far round it the sulphur lies], round the crater's lip; springs: [x, z, the water's level, how far out
            // to look for its shore], a rim of sinter round it)
            vents: [[-330, 90, 62], [-285, 215, 40], [-215, -300, 70], [200, -290, 55], [390, 40, 62], [260, -430, 44], [-440, -250, 74]],
            springs: [[-2150, 1250, 150, 76]],
            // (fields: young lava [x, z, how far, how young (1 glows in its cracks at dusk)]; fumaroles: [x, z, how far]; delta:
            // the black sand fan; shelves: flat black rock at the sea, [x, z])
            fields: [[850, 2350, 390, 1], [2300, 1500, 410, 0]], fumaroles: [[2100, 2900, 200], [-2800, 180, 180]], delta: [520, 4220, 430], apex: [430, 3900],
            shelves: [[3842, 336], [1313, -3608]] },
        // (seam: a crack that glows at night, a path [x, z, half its width])
        seam: [[1080, -40, 4], [1290, 10], [1500, -20], [1700, 40], [1900, 20]],
        props: [{ model: "cargo_coaster", at: [-1525, 3620], hdg: 62, y: 0.6, tilt: [0, 7] }, { model: "chapel", at: [3000, 1480], hdg: 210, y: -4.2 }, { model: "house_tin_cottage", at: [-338, 1026], hdg: 120 }, { model: "drums_cluster", at: [-324, 1040], hdg: 20 }], tufts: { to: 420 }, strip: [58, 54, 52],
    },
    winterhark: {
        runway: { base: "#8f98a3", patch: "#b4bdc6", stone: "#56534f", rut: "#55524e", stones: 0.7 },
        mark: { hood: "Fire and ice", say: "a glacier and icebergs", sign: [["#d6eefa", "M-15 7L-7 -10L-2 0L4 -14L15 7z"], ["#7fe0ff", "M-15 12L-8 10L0 12L8 10L15 12", 2.5]] },
        ground: { kind: "ice", from: 420, to: 900 }, map: { low: [124, 118, 100], high: [246, 249, 252], from: 380, to: 820, rock: [98, 98, 104] }, tufts: 0, props: [{ model: "house_tin_cottage", at: [-306, 1800], hdg: 94 }, { model: "drums_cluster", at: [-318, 1812], hdg: 40 }], strip: [104, 100, 94],
    },
    hacklestone: {
        runway: { base: "#8b867b", patch: "#a19b8d", stone: "#c3bdae", rut: "#68614f", stones: 0.6 },
        bank: { n: 30, r: 2800, y: 900, h: 140, size: 1500, wide: 2.6, strength: 0.9, base: 690 },
        mark: { hood: "Stone country", say: "lanes of stone blades", sign: [["#ffc935", "M-13 12L-10.5 -8L-8 12zM-6 12L-3.5 -13L-1 12zM1 12L3.5 -10L6 12zM8 12L10.5 -14L13 12z"]] },
        // (tones: the stone from the depths to the tips, and its rusty patches)
        water: { shallow: [0.24, 0.72, 0.66], deep: [0.02, 0.2, 0.24] },
        ground: { kind: "dry", grass: null, rock: "#a9a59b", tones: ["#565f6a", "#96806a", "#d6c094", "#a65c34"], gold: "#eeb65a", court: [442, -130, 252], tooth: [440, -80] },
        relics: [{ what: "bridge", from: [122, 209.3, 88], to: [122.2, 209.3, 117], wide: 1.6, sag: 0.9 }, { what: "bridge", from: [138, 209.3, 87], to: [157, 209.3, 84.6], wide: 1.6, sag: 0.6 }],
    },
    lanternwell: { runway: { base: "#8f8468", patch: "#76763f", stone: "#b4ad9a", rut: "#7a6348", stones: 0.3 }, bank: { n: 40, r: 4200, y: 1100, h: 140, size: 1500, wide: 2.6, strength: 0.8, base: 900 }, mark: { hood: "Stone country", say: "a hall under the island", sign: [["#ffc935", "M-15 11V2a15 15 0 0 1 30 0v9H7V5a7 7 0 0 0 -14 0v6z"]] }, near: 30000, ground: { kind: "karst" } },
};

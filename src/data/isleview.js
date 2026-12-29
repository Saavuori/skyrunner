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
//   strip    the ground's colour round its strips (0 to 255), for the runway's edges
//   near     how near the aircraft must be (m) before the island is built, where it is less than src/data/epic.js BUILD says (so that
//            what cannot be reached for a while costs nothing at Home Key)
//   map      its colours on the chart (0 to 255): low and high, from and to which height (m); rock: on steep ground; green: where plants grow at all
//   props, relics   more of what src/data/epic.js props and relics are: the things its secrets speak of
// Bump VERSION when any of it changes.
export const VERSION = 1;

export const VIEW = {
    stillwater: { tufts: 0, map: { low: [239, 226, 184], high: [104, 158, 92], from: 3, to: 14 }, strip: [214, 192, 148] },
    palesand: {
        ground: { kind: "dune", sand: "#d9ccb2", shade: "#bba884" }, map: { low: [244, 236, 216], high: [255, 250, 236], from: 3, to: 45, green: true }, tufts: 0, strip: [226, 214, 188],
    },
    skyglass: {
        ground: { kind: "salt", r: 3060, salt: "#d2cfc8", crust: "#ab9f8c", grass: "#8f7a55", rock: "#8a7358", dry: [1750, 1450, 620] }, map: { low: [250, 250, 248], high: [176, 146, 108], from: 5, to: 40 }, tufts: 0, strip: [226, 221, 210],
    },
    highshade: {
        ground: { kind: "dry", grass: "#b09a66", rock: "#cfc5b2" }, map: { low: [214, 196, 146], high: [128, 146, 88], from: 60, to: 260, rock: [206, 198, 180] }, strip: [158, 140, 96],
    },
    emberhorn: {
        near: 30000, map: { low: [92, 140, 78], high: [70, 62, 60], from: 260, to: 700, rock: [84, 76, 72] },
        ground: { kind: "ash", from: 430, to: 760, olive: [-3045, -1485, 190] },
        // (seam: a crack that glows at night, a path [x, z, half its width])
        seam: [[1080, -40, 4], [1290, 10], [1500, -20], [1700, 40], [1900, 20]],
        props: [{ model: "cargo_coaster", at: [-1525, 3620], hdg: 62, y: 0.6, tilt: [0, 7] }, { model: "chapel", at: [3000, 1480], hdg: 210, y: -4.2 }, { model: "house_tin_cottage", at: [-338, 1026], hdg: 120 }, { model: "drums_cluster", at: [-324, 1040], hdg: 20 }], tufts: { to: 420 }, strip: [58, 54, 52],
    },
    winterhark: {
        ground: { kind: "ice", from: 420, to: 900 }, map: { low: [124, 118, 100], high: [246, 249, 252], from: 380, to: 820, rock: [98, 98, 104] }, tufts: 0, props: [{ model: "house_tin_cottage", at: [-306, 1800], hdg: 94 }, { model: "drums_cluster", at: [-318, 1812], hdg: 40 }], strip: [104, 100, 94],
    },
    hacklestone: {
        ground: { kind: "dry", grass: null, rock: "#a9a59b" },
        relics: [{ what: "bridge", from: [122, 209.3, 88], to: [122.2, 209.3, 117], wide: 1.6, sag: 0.9 }, { what: "bridge", from: [138, 209.3, 87], to: [157, 209.3, 84.6], wide: 1.6, sag: 0.6 }],
    },
    lanternwell: { near: 30000, ground: { kind: "dry", grass: null, rock: "#b9b3a4" } },
};

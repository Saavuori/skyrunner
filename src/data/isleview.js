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
//   props, relics   more of what src/data/epic.js props and relics are: the things its secrets speak of
// Bump VERSION when any of it changes.
export const VERSION = 1;

export const VIEW = {
    stillwater: { tufts: 0, strip: [214, 192, 148] },
    palesand: {
        ground: { kind: "dune", sand: "#d9ccb2", shade: "#bba884" }, tufts: 0, strip: [226, 214, 188],
    },
    skyglass: {
        ground: { kind: "salt", r: 3060, salt: "#d2cfc8", crust: "#ab9f8c", grass: "#8f7a55", rock: "#8a7358", dry: [1750, 1450, 620] }, tufts: 0, strip: [226, 221, 210],
    },
    highshade: {
        ground: { kind: "dry", grass: "#b09a66", rock: "#cfc5b2" }, strip: [158, 140, 96],
    },
    emberhorn: {
        ground: { kind: "ash", from: 430, to: 760, olive: [-3045, -1485, 190] }, tufts: { to: 420 }, strip: [58, 54, 52],
    },
    winterhark: {
        ground: { kind: "ice", from: 420, to: 900 }, tufts: 0, strip: [104, 100, 94],
    },
    hacklestone: { ground: { kind: "dry", grass: null, rock: "#a9a59b" } },
    lanternwell: { ground: { kind: "dry", grass: null, rock: "#b9b3a4" } },
};

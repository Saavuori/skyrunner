// ---------- content: the computer pilots ----------
// Somebody to beat on every table (src/board.js), marked as computer pilots wherever they stand, and never counted as
// people. Each figure is a flight one of the tests' pilots flew (tests/challenges.test.js), from clumsy to very good, so
// every one of them can truly be flown. Names of our own. Bump VERSION when a figure changes.
export const VERSION = 1;

// table id: [name, score, the thing in words]
export const RIVALS = {
    spot: [
        ["Pip", 198, "128 m past the line"], ["Tansy", 500, "80 m past the line"], ["Bram", 849, "38 m past the line"], ["Ottilie", 903, "23 m past the line"],
    ],
    gates: [
        ["Pip", 106, "65.1 s"], ["Tansy", 459, "55.6 s"], ["Bram", 633, "50.9 s"], ["Ottilie", 920, "43.2 s"],
    ],
    skim: [
        ["Pip", 66, "526 m under 8 m"], ["Tansy", 453, "1,386 m under 8 m"], ["Bram", 636, "1,445 m under 8 m"], ["Ottilie", 947, "1,493 m under 8 m"],
    ],
    low: [],
    landing: [],
    takeoff: [],
    ski: [],
};

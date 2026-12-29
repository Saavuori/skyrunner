// ---------- content: the computer pilots ----------
// Somebody to beat on every table (src/board.js), marked as computer pilots wherever they stand, and never counted as
// people. Each figure is a flight one of the tests' pilots flew (tests/challenges.test.js), from clumsy to very good, so
// every one of them can truly be flown. Names of our own. Bump VERSION when a figure changes.
export const VERSION = 2;

// table id: [name, score, the thing in words]
export const RIVALS = {
    spot: [
        ["Pip", 153, "105 m past the line"], ["Tansy", 447, "49 m past the line"], ["Bram", 825, "15 m past the line"], ["Ottilie", 911, "9.6 m past the line"],
    ],
    gates: [
        ["Pip", 106, "65.1 s"], ["Tansy", 459, "55.6 s"], ["Bram", 633, "50.9 s"], ["Ottilie", 920, "43.2 s"],
    ],
    skim: [
        ["Pip", 56, "356 m under 8 m"], ["Tansy", 300, "788 m under 8 m"], ["Bram", 538, "796 m under 8 m"], ["Ottilie", 915, "879 m under 8 m"],
    ],
    low: [],
    landing: [],
    takeoff: [],
    ski: [],
};

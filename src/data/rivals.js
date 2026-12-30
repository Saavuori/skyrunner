// ---------- content: the computer pilots ----------
// Somebody to beat on every table (src/board.js), marked as computer pilots wherever they stand, and never counted as
// people. Each figure is a flight one of the tests' pilots flew (tests/challenges.test.js), from clumsy to very good, so
// every one of them can truly be flown. Names of our own. Bump VERSION when a figure changes.
export const VERSION = 5;

// table id: [name, score, the thing in words (a record's figure says it itself)]
export const RIVALS = {
    spot: [
        ["Pip", 153, "105 m past the line"], ["Tansy", 447, "49 m past the line"], ["Bram", 825, "15 m past the line"], ["Ottilie", 911, "9.6 m past the line"],
    ],
    gates: [
        ["Pip", 106, "65.1 s"], ["Tansy", 459, "55.6 s"], ["Bram", 633, "50.9 s"], ["Ottilie", 920, "43.2 s"],
    ],
    skim: [
        ["Pip", 433, "459 m on the water"], ["Tansy", 618, "480 m on the water"], ["Bram", 850, "621 m on the water"], ["Ottilie", 988, "694 m on the water"],
    ],
    ],
    low: [["Pip", 446, ""], ["Tansy", 1072, ""], ["Bram", 3553, ""], ["Ottilie", 6673, ""]],
    takeoff: [["Pip", 277, ""], ["Tansy", 168, ""], ["Bram", 133, ""], ["Ottilie", 98, ""]],
    landing: [["Pip", 172, ""], ["Tansy", 103, ""], ["Bram", 71, ""], ["Ottilie", 54, ""]],
    ski: [["Pip", 89, ""], ["Tansy", 304, ""], ["Bram", 527, ""], ["Ottilie", 1648, ""]],
    glide: [["Pip", 564, ""], ["Tansy", 763, ""], ["Bram", 1085, ""], ["Ottilie", 1744, ""]],
    inverted: [["Pip", 218, ""], ["Tansy", 422, ""], ["Bram", 840, ""], ["Ottilie", 1814, ""]],
    loop: [["Pip", 54, ""], ["Tansy", 29, ""], ["Bram", 10, ""], ["Ottilie", 4, ""]],
    soft: [["Pip", 97, ""], ["Tansy", 74, ""], ["Bram", 45, ""], ["Ottilie", 30, ""]],
};

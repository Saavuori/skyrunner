import { dcos, dsin, hash2, u01 } from "./dmath.js";

// ---------- icebergs as solid things ----------
// An island's `ice.bergs` (src/data/isles/winterhark.js: [kind, x, z, turned, scale]) as solids like its arches of rock (world/epic.js partsOf):
// chains of balls, from which both the mesh and what an aircraft hits are made. Pure and the same in every browser.
const RAD = Math.PI / 180;
const KINDS = {
    // worn right through: the gate to fly under, its way along the berg's heading
    arch: [[[-31, -9, 0, 14], [-30, 8, 0, 12.5], [-24, 25, 0, 11.5], [-12, 36, 0, 11], [2, 39, 1, 11.5], [15, 35, 0, 11], [26, 24, 0, 12], [31, 8, 0, 13.5], [32, -9, 0, 15]], [[-34, -6, 10, 11], [-33, 14, 9, 7]], [[35, -6, -9, 13], [34, 17, -6, 8], [37, 30, -5, 4]]],
    // broken off a flat shelf
    table: [[[-34, 2, -13, 16], [-12, 3, -15, 17], [12, 2, -14, 17], [33, 1, -11, 15]], [[-32, 2, 11, 16], [-10, 3, 14, 17], [13, 2, 13, 16], [31, 1, 12, 14]], [[-30, 15, -4, 9], [-8, 16, 1, 10], [14, 15, 0, 10], [29, 13, 2, 8]]],
    spire: [[[-3, -6, 0, 24], [0, 14, 2, 17], [3, 32, 1, 11], [5, 48, -1, 6.5], [6, 60, -2, 3]], [[17, -5, 8, 16], [21, 10, 10, 9], [23, 22, 11, 4]], [[-20, -6, -7, 15], [-24, 8, -9, 7]]],
    // turned over: smooth and round
    rolled: [[[-17, -2, 0, 17], [0, 3, 3, 20], [18, -1, 1, 16]], [[4, 14, 2, 11], [15, 12, 0, 8]]],
};
export function bergSolids(D) {
    return ((D.ice && D.ice.bergs) || []).map(([kind, x, z, turn, k], i) => {
        const c = dcos(turn * RAD), s = dsin(turn * RAD), q = n => u01(hash2(i, n, D.seed + 1501));
        return { id: `berg${i}`, cell: kind === "arch" ? 3.2 : 4, rough: kind === "rolled" ? 0.25 : 0.6, melt: kind === "rolled" ? 9 : 5, chains: KINDS[kind].map((L, j) => L.map(([a, y, b, r], n) => { const j1 = kind === "arch" ? 1 : 0.88 + 0.24 * q(j * 9 + n); return [x + (a * c + b * s) * k, y * k * j1, z + (a * s - b * c) * k, r * k * j1]; })) };
    });
}

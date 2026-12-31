import * as THREE from "three";

export const $ = id => document.getElementById(id);
export const V3 = THREE.Vector3, Q = THREE.Quaternion;
export const UP = new V3(0, 1, 0);
// the smooth noise and the seeded random numbers are the deterministic ones (world/dmath.js), the same in every
// browser: the world's shape and the physics use them, and so may everything else
export { clamp, smooth, legacyNoise as noise, legacyFbm as fbm, rng } from "./world/dmath.js";

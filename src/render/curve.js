// ---------- the planet's curve, drawn ----------
// docs/ARCHITECTURE.md ("Streamed terrain"). The game runs in a flat frame (world/origin.js), so the physics never
// sees the curve; the drawing adds it. Every node material's vertices drop d²/2R below the flat frame, d metres
// (beyond CURVE.start) from the camera across the ground, along the frame's up: the sea and the far terrain fall
// away to a horizon. Done in view space after the model-view transform, so it applies to every mesh, instance,
// sprite and shadow alike. main.js turns it on for the main view only (curveOn / curveOff):
// the shore map and the hangar's views stay flat. A material can opt out with material.userData.flat = true.
import * as THREE from "three";
import { cameraProjectionMatrix, cameraViewMatrix, cameraWorldMatrix, length, max, positionView, vec4 } from "three/tsl";
import { uniform } from "./uniforms.js";
import { CURVE } from "../data/terrain.js";
import { RADIUS } from "../world/planet.js";

export const curveU = { k: uniform(0), eye: uniform(new THREE.Vector3()), start: uniform(CURVE.start) };
const base = THREE.NodeMaterial.prototype.setupModelViewProjection;
THREE.NodeMaterial.prototype.setupModelViewProjection = function (builder) {
    if (this.userData && this.userData.flat) return base.call(this, builder);
    const pv = positionView, pw = cameraWorldMatrix.mul(vec4(pv, 1)).xyz;
    const d = max(length(pw.xz.sub(curveU.eye.xz)).sub(curveU.start), 0), drop = d.mul(d).mul(curveU.k);
    const up = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;
    return cameraProjectionMatrix.mul(vec4(pv.sub(up.mul(drop)), 1));
};
// how far below the flat frame the drawing puts a point d metres from the camera
export const dropAt = d => { const k = Math.max(0, d - CURVE.start); return k * k / (2 * RADIUS); };
// on for a view from `eye` (the main camera), off for any other
export function curveOn(eye) { curveU.k.value = 1 / (2 * RADIUS); curveU.eye.value.copy(eye); }
export function curveOff() { curveU.k.value = 0; }

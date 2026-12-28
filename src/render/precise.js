import * as THREE from "three";
import { Fn, cameraViewMatrix, mat3, mat4, modelWorldMatrix, renderGroup, uniform, vec3, vec4 } from "three/tsl";

// ---------- where things are, exactly, with nothing sent for what stands still ----------
// The graphics card counts with 7 digits: 60 km from the frame's origin that is steps of 4 mm, and what is near the eye jitters.
// three.js's own answer (renderer.highPrecision) works out every object's matrix against the camera on the processor, and four more
// for its shadows: all new, and sent, for every object in every pass of every frame. Here each place is told in two parts instead,
// a whole number of cells of CELL metres and the rest. The object's own two change only when it moves; the camera's are sent once
// a pass; and the shader takes one from the other, the whole numbers first, which is exact.
// (three.js's own uniform here, not render/uniforms.js's: these ARE each object's own)
const CELL = 1024;
const split = (x, y, z, cell, lo) => { cell.set(Math.floor(x / CELL), Math.floor(y / CELL), Math.floor(z / CELL)); lo.set(x - cell.x * CELL, y - cell.y * CELL, z - cell.z * CELL); };
const _c = new THREE.Vector3(), _l = new THREE.Vector3();
const part = (type, of) => {
    const lo = type === "vec3", u = uniform(new THREE.Vector3(), type), set = (f, self) => { const e = of(f); split(e[12], e[13], e[14], lo ? _c : self.value, lo ? self.value : _l); };
    return { u, set };
};
const objectPart = (type, of) => { const { u, set } = part(type, of); return u.onObjectUpdate((f, self) => { set(f, self); }); };
const cameraPart = (type, of) => { const { u, set } = part(type, of); return u.setGroup(renderGroup).onRenderUpdate((f, self) => { set(f, self); }); };

const here = f => f.object.matrixWorld.elements, eye = f => f.camera.matrixWorld.elements;
const oCell = objectPart("ivec3", here), oLo = objectPart("vec3", here), cCell = cameraPart("ivec3", eye), cLo = cameraPart("vec3", eye);
const seen = (view, cell, lo, atCell, atLo, turn) => { const A = view.mul(turn), at = view.mul(vec3(cell.sub(atCell)).mul(CELL).add(lo.sub(atLo))); return mat4(vec4(A.element(0), 0), vec4(A.element(1), 0), vec4(A.element(2), 0), vec4(at, 1)); };
export const preciseModelView = Fn(() => seen(mat3(cameraViewMatrix), oCell, oLo, cCell, cLo, mat3(modelWorldMatrix)))().toVar("preciseModelView");

// the same a frame ago, for the motion the anti-aliasing follows (render/motion.js)
const past = new WeakMap();
const before = (o, M, frame) => {
    let r = past.get(o); if (!r) past.set(o, r = { frame, now: M.elements.slice(), was: M.elements.slice() });
    if (r.frame !== frame) { r.frame = frame; const w = r.was; r.was = r.now; r.now = w; for (let i = 0; i < 16; i++) w[i] = M.elements[i]; }
    return r.was;
};
const camWas = f => before(f.camera, f.camera.matrixWorld, f.frameId), objWas = f => before(f.object, f.object.matrixWorld, f.frameId);
const pCell = cameraPart("ivec3", camWas), pLo = cameraPart("vec3", camWas), qCell = objectPart("ivec3", objWas), qLo = objectPart("vec3", objWas);
// (the last frame's view: the camera's turn is not scaled, so its inverse is the other way round)
const pView = uniform(new THREE.Matrix3()).setGroup(renderGroup).onRenderUpdate((f, self) => { self.value.setFromMatrix4(_m.fromArray(camWas(f))).transpose(); });
const qTurn = uniform(new THREE.Matrix3()).onObjectUpdate((f, self) => { self.value.setFromMatrix4(_m.fromArray(objWas(f))); });
const _m = new THREE.Matrix4();
// moves: whether the object itself may have moved since; what its material places in the world has not
export const wasModelView = moves => moves ? seen(pView, qCell, qLo, pCell, pLo, qTurn) : seen(pView, oCell, oLo, pCell, pLo, mat3(modelWorldMatrix));

export function precise(renderer) { renderer.contextNode.value.modelViewMatrix = preciseModelView; }

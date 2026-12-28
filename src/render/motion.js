import { modelViewMatrix, positionLocal, positionPrevious, sub, velocity } from "three/tsl";
import { wasModelView } from "./precise.js";

// ---------- where each point was a frame ago ----------
// The temporal anti-aliasing finds each pixel in the last picture by its motion. three.js takes a vertex's last place from
// the mesh's own positions, which is wrong for everything here whose vertices are placed by its material (the streamed
// ground, the sea, the grass, the far trees): those stand still in the world, so their last place is where they are now, seen by the last
// frame's camera. Without this their history is thrown away or smeared, and the picture is never sharp in flight.
// And both places are told from the camera exactly (render/precise.js): three.js's last one is the graphics card's own sum, some
// millimetres out far from the frame's origin, a false motion of several pixels in the cabin and in the grass.
const V = velocity.constructor.prototype;
V.setup = function (builder) {
    const placed = !!(builder.material && builder.material.positionNode);
    const now = this.currentProjectionMatrix.mul(modelViewMatrix).mul(positionLocal);
    const was = this.previousProjectionMatrix.mul(wasModelView(!placed)).mul(placed ? positionLocal : positionPrevious);
    return sub(now.xy.div(now.w), was.xy.div(was.w));
};

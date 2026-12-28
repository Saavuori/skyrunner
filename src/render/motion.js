import { modelWorldMatrix, positionLocal, sub, velocity, modelViewMatrix } from "three/tsl";

// ---------- where each point was a frame ago ----------
// The temporal anti-aliasing finds each pixel in the last picture by its motion. three.js takes a vertex's last place from
// the mesh's own positions, which is wrong for everything here whose vertices are placed by its material (the streamed
// ground, the sea, the grass, the far trees): those stand still in the world, so their last place is where they are now, seen by the last
// frame's camera. Without this their history is thrown away or smeared, and the picture is never sharp in flight.
const V = velocity.constructor.prototype, base = V.setup;
V.setup = function (builder) {
    if (!builder.material || !builder.material.positionNode) return base.call(this, builder);
    const now = this.currentProjectionMatrix.mul(modelViewMatrix).mul(positionLocal);
    const was = this.previousProjectionMatrix.mul(this.previousCameraViewMatrix).mul(modelWorldMatrix).mul(positionLocal);
    return sub(now.xy.div(now.w), was.xy.div(was.w));
};

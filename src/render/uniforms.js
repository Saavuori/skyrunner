// ---------- the values the shaders share ----------
// three.js's uniform() is made for a value of one object's own: it is looked at again for every object in every pass, and the
// object's buffer sent again when it changed. The game's are all the same for everything drawn in a pass (the time, the wind, the
// sun, a material's own numbers), so they go in the group that is looked at and sent once a pass (three.js renderGroup).
// Every module takes uniform from here, not from three/tsl (the tests check it). One that is set between two objects of the same pass (in
// onBeforeRender, onObjectUpdate) would need three.js's own.
import { renderGroup, uniform as own, uniformArray as ownArray } from "three/tsl";
export const uniform = (value, type) => own(value, type).setGroup(renderGroup);
// (an array is a buffer of its own, sent again for every object that reads it even when nothing in it changed: once a pass here)
export const uniformArray = (values, type) => ownArray(values, type).setGroup(renderGroup);

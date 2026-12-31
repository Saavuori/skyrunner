// ---------- shaders made before they are first seen ----------
// What an island is drawn with is put together at its first look, 10 to 36 ms of one frame each, and in flight that was
// seen as jolts: other islands' lakes, rock and mists, met for the first time as one climbs. Under the cover before a flight
// everything that is built is put together instead. What can be met later registers here: warmList.add(() => meshes), and
// every mesh it gives (hidden ones and empty copies too) is made ready on the view's own targets.
// (this module takes nothing from others, so that any of them can register here as it loads)
export const warmList = new Set();
export const WARM = { made: 0 };
const known = new WeakSet();   // materials made ready, or asked for
let queue = [];
// the dearest first, by what was measured (water and rock 16 to 36 ms, the cover and the animals about 15, the rest less): what
// is left when the aircraft moves off is then the cheap end
const COST = [/^(lake|river|fall)/, /solid/, /ground cover|^creature/, /mist|spray|foam|smoke/];
const rank = o => { const i = COST.findIndex(r => r.test(o.name)); return i < 0 ? COST.length : i; };

export const warmPending = () => queue.length;
// (what is still waiting stays: it is known already and would not be taken up again)
export function warmStart() {
    for (const give of warmList) for (const o of give()) if (o.isMesh && o.material && !Array.isArray(o.material) && o.geometry && !known.has(o.material)) { known.add(o.material); queue.push(o); }
    queue.sort((a, b) => rank(a) - rank(b));
}
function make(o, { renderer, camera, scene, post }) {
    // (a mesh drawn by a pass of its own, into a picture with no other outputs: userData.aside = { scene, target, done() })
    const aside = o.userData.aside;
    if (aside) {
        const was = renderer.getRenderTarget(), outs = renderer.getMRT();
        renderer.setRenderTarget(aside.target); renderer.setMRT(null);
        const made = renderer.compileAsync(o, camera, aside.scene);
        renderer.setRenderTarget(was); renderer.setMRT(outs);
        made.catch(e => console.warn("warm:", o.name, e)).finally(aside.done);
        WARM.made++;
        return;
    }
    const sp = post.world && post.world.sp;
    // (a mesh that is only now and then in the scene, userData.loose, is lent to it for the asking)
    if (!sp || !o.parent && !o.userData.loose) return;
    const lent = !o.parent, none = lent && o.geometry.instanceCount === 0;
    if (lent) scene.add(o);
    if (none) o.geometry.instanceCount = 1;
    // (compileAsync takes only what it would draw: shown for the asking, which it has read by the time it gives way)
    const was = [];
    for (let q = o; q && q !== scene; q = q.parent) { was.push([q, q.visible]); q.visible = true; }
    const cull = o.frustumCulled, target = renderer.getRenderTarget(), mrt = renderer.getMRT();
    o.frustumCulled = false;
    renderer.setRenderTarget(sp.renderTarget); renderer.setMRT(sp.getMRT());
    const done = renderer.compileAsync(o, camera, scene);
    renderer.setRenderTarget(target); renderer.setMRT(mrt);
    o.frustumCulled = cull;
    for (const [q, v] of was) q.visible = v;
    if (lent) scene.remove(o);
    if (none) o.geometry.instanceCount = 0;
    done.catch(e => console.warn("warm:", o.name, e));
    WARM.made++;
}
// makes ready for about `ms` of this frame, at least one (view: { renderer, camera, scene, post })
// (want: only those it picks, the rest left waiting)
export function warmStep(ms, view, want) {
    const t0 = performance.now();
    while (queue.length) {
        const i = want ? queue.findIndex(want) : 0;
        if (i < 0) break;
        make(queue.splice(i, 1)[0], view);
        if (performance.now() - t0 >= ms) break;
    }
}

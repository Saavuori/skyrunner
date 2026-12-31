// ---------- flying together: the others on screen ----------
// The nearest few are the game's own aircraft models (as many as the graphics tier allows), made as their models arrive
// and merged to a handful of draws; all the rest are one simple shape in one draw, and a light in another for those far
// off. Names with distances over the near ones (never on one another: net/labels.js). Nothing here is solid: players pass through each other.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FAR, MODELS } from "../data/net.js";
import { wantAsset } from "../assets.js";

import { camera, lin, renderer, scene } from "../render/graphics.js";
import { tier } from "../render/tier.js";
import { movers } from "../render/shadowkeep.js";
import { cloneBaked } from "../render/batch.js";
import { dropAt } from "../render/curve.js";
import { cloneRig, dressRig, poseRig, rigCopy } from "../plane/rig.js";
import { lodFor, modelId, rigFor } from "../plane/aircraft.js";
import { floatGear } from "../plane/upgrades.js";
import { plane } from "../plane/model.js";
import { AC, fits } from "../progress.js";
import { groundAt } from "../world/jobs.js";
import { frame, frameNo, toHome } from "../world/origin.js";
import { DOTS } from "./peers.js";
import { OTHER_CRAFT } from "./craft.js";
import { F } from "./protocol.js";
import { nameText } from "./client.js";
import { placeNames } from "./labels.js";

const CAP = 128;
// (m) one this near our own aircraft is drawn smaller, to nothing at the first figure: players pass through each
// other, and all start at the same spot on a strip. Those standing in each other elsewhere stay.
const CLEAR = [9, 12];
let shapes = null, lights = null, tags = null;
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();

// a plain high-wing aeroplane, nose towards -z: round fuselage tapering to the tail, the wing straight across on top of
// the cabin, tailplane and fin
function shapeGeometry() {
    const box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
    const tube = (front, back, len, z) => { const g = new THREE.CylinderGeometry(back, front, len, 8); g.rotateX(Math.PI / 2); g.translate(0, 0, z); return g; };
    return mergeGeometries([
        tube(0.42, 0.66, 1.3, -2.85), tube(0.66, 0.6, 2.4, -1.0), tube(0.6, 0.14, 4.6, 2.5),
        box(0.95, 0.45, 1.7, 0, 0.62, -0.7), box(10.8, 0.17, 1.5, 0, 0.92, -0.65),
        box(3.5, 0.1, 0.85, 0, 0.25, 4.35), box(0.12, 1.35, 0.95, 0, 0.85, 4.4),
    ]);
}
const HAZY = new THREE.Color(0.32, 0.34, 0.37);   // (the paints are greyed towards this: far off, bright ones looked like paper)
// made when the player joins, at a quiet moment, and their shaders with them: nothing new is met in flight
export function viewStart() {
    if (!shapes) {
        const add = (geo, mat, name) => {
            const m = new THREE.InstancedMesh(geo, mat, CAP);
            m.name = name; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.userData.everywhere = true;
            for (let i = 0; i < CAP; i++) m.setColorAt(i, _c.set(0xffffff));
            m.count = 0; scene.add(m);
            return m;
        };
        shapes = add(shapeGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0 }), "others: shapes");
        lights = add(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), "others: lights");
        tags = document.createElement("div"); tags.id = "netTags"; document.body.appendChild(tags);
    }
    shapes.visible = lights.visible = true; tags.hidden = false;
    const n = shapes.count; shapes.count = lights.count = 1;
    _m.makeScale(0, 0, 0); shapes.setMatrixAt(0, _m); lights.setMatrixAt(0, _m);
    for (const m of [shapes, lights]) renderer.compileAsync(m, camera, scene).catch(() => {});
    shapes.count = lights.count = n;
}
export function viewStop() {
    for (const m of models.splice(0)) drop(m);
    DOTS.length = 0; here.length = 0; OTHER_CRAFT.length = 0;
    if (!shapes) return;
    shapes.visible = lights.visible = false; shapes.count = lights.count = 0;
    tags.hidden = true; noNames();
}

// ---- the models: a few, lent to whoever is near ----
// A player's aircraft is drawn with the game's model made still: posed once, and merged to a mesh per material in a
// template that all who look alike share. (Moving parts would need skinning, which costs three.js 2 ms of script a
// frame for each aircraft.) Only the propeller is told apart: its blades while the engine is off, a faint disc while
// it runs. A new model costs three.js some frames' work, so models are kept for the whole visit and lent again.
const models = [];         // { key, full, group, blades, discs, peer, used }
const templates = new Map();   // key -> { parts: [{ geometry, material, order, blade, cast }], discs: [[x, y, z, r]] }
const POOL = 24, EVERY = 0.5;   // (the most kept, and the seconds between two templates made)
let madeAt = -1e9, disc = null;
export const VIEW_LIMIT = { models: null, made: 0, shadows: true };   // (for the tests: a number of models in place of the tier's; no shadows)
const keyOf = (p, full) => `${p.plane}|${full ? 1 : 0}|${p.flags & F.gearUp ? 1 : 0}|${Object.values(p.up).join("")}`;

const POSE = { flap: 0, ailL: 0, ailR: 0, elev: 0, rud: 0, spoil: 0, comp: [0.1, 0.1, 0.1], roll: 0, spin: 0, blur: 0, strobe: false, beacon: false, lamps: 0, gear: 1, wrud: 0, fold: 0, furl: 0, thr: 0, brk: 0 };
const KEPT = ["position", "normal", "uv", "color", "tangent"];
const opaque = new Map();   // blade materials of our own: the model's are shared with the player's aircraft, and fade with its propeller
function template(p, full) {
    const R = full ? rigFor(p.plane) : lodFor(p.plane);
    if (!R) return null;
    let rig;
    if (full) {
        rig = rigCopy(R, cloneBaked(R.root));
        // (what the player's own aircraft may have had taken off or put away)
        for (const g of rig.gear) g.wheel.visible = true;
    } else rig = cloneRig(R);
    dressRig(rig, p.up);
    rig.root.visible = true;
    const before = (rig.bladeMats || []).map(m => m.opacity);
    POSE.gear = p.flags & F.gearUp ? 0 : 1;
    poseRig(rig, POSE, 0);
    (rig.bladeMats || []).forEach((m, i) => { m.opacity = before[i]; });
    const root = new THREE.Group(); root.add(rig.root);
    if ((p.up.floats || 0) >= 1 && fits("floats", p.plane)) {
        const f = floatGear.clone(true); f.visible = true; root.add(f);
        for (const u of rig.ups) if (u.upg === "gear") u.node.visible = false;
        for (const g of rig.gear) { if (g.leg) g.leg.visible = false; g.wheel.visible = false; }
    }
    root.updateMatrixWorld(true);
    const blades = new Set();
    for (const q of rig.props) q.node.traverse(o => { if (o !== q.spinner && /^Blades/.test(o.name)) o.traverse(c => blades.add(c)); });
    const groups = new Map();
    const walk = o => {
        if (!o.visible || o.userData.live) return;
        if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && o.material && !Array.isArray(o.material)) {
            const g = o.geometry, blade = blades.has(o);
            const key = [o.material.uuid, o.renderOrder, o.castShadow, blade, KEPT.filter(k => g.attributes[k]).join(), !!g.index].join("|");
            if (!groups.has(key)) groups.set(key, { list: [], o, blade });
            groups.get(key).list.push(o);
        }
        o.children.forEach(walk);
    };
    walk(root);
    const parts = [];
    for (const { list, o, blade } of groups.values()) {
        const geos = list.map(m => {
            const g = m.geometry.clone();
            for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k];
            for (const k of Object.keys(g.attributes)) if (!KEPT.includes(k)) g.deleteAttribute(k);
            g.clearGroups();
            g.applyMatrix4(m.matrixWorld);
            // (a mirrored part's faces turn inside out: wound the other way again)
            if (m.matrixWorld.determinant() < 0 && g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 2]; a[i + 2] = t; } }
            return g;
        });
        const geometry = mergeGeometries(geos);
        geos.forEach(g => g.dispose());
        if (!geometry) continue;
        let material = o.material;
        if (blade) { material = opaque.get(o.material); if (!material) { material = o.material.clone(); material.transparent = false; material.opacity = 1; opaque.set(o.material, material); } }
        parts.push({ geometry, material, order: o.renderOrder, blade, cast: o.castShadow });
    }
    return { parts, discs: rig.props.map(q => { const at = q.node.getWorldPosition(new THREE.Vector3()); return [at.x, at.y, at.z - 0.02, q.r]; }) };
}
// a model off a template: its meshes share the template's shapes and the materials
function make(key, full, T) {
    disc ||= { geometry: new THREE.CircleGeometry(1, 32), material: new THREE.MeshBasicMaterial({ color: lin("#3a3a40"), transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }) };
    const group = new THREE.Group(); group.name = "another player"; group.userData.everywhere = true;
    const blades = [], discs = [];
    for (const part of T.parts) {
        const m = new THREE.Mesh(part.geometry, part.material);
        m.renderOrder = part.order; m.receiveShadow = true;
        m.castShadow = full && part.cast;   // (the far copy casts none: each is a draw)
        group.add(m);
        if (part.blade) blades.push(m);
    }
    for (const [x, y, z, r] of T.discs) {
        const m = new THREE.Mesh(disc.geometry, disc.material);
        m.position.set(x, y, z); m.scale.setScalar(r); group.add(m); discs.push(m);
    }
    scene.add(group);
    if (full) movers.set(group, 1);
    return { key, full, group, blades, discs, peer: null, used: 0 };
}
function drop(m) { scene.remove(m.group); movers.delete(m.group); }
// (templates nobody's model is made from any more are let go, the oldest first)
function trim() {
    if (templates.size <= POOL) return;
    for (const [key, T] of templates) if (!models.some(m => m.key === key)) {
        for (const part of T.parts) part.geometry.dispose();
        templates.delete(key);
        return;
    }
}
function pose(m, p) {
    const running = !!(p.flags & F.engine);
    for (const b of m.blades) b.visible = !running;
    for (const d of m.discs) d.visible = running;
}

// ---- names ----
// whether the ground stands between the eye and a player (their name is then not written over the hill that hides
// them): the line looked along against the ground's height, a step every 40 m or so
function hidden(p) {
    const e = camera.position, dx = p.pos[0] - e.x, dy = p.pos[1] + 2 - e.y, dz = p.pos[2] - e.z, n = Math.min(48, Math.ceil(p.view / 40));
    for (let i = 1; i < n; i++) { const t = i / n; if (groundAt(e.x + dx * t, e.z + dz * t) > e.y + dy * t) return true; }
    return false;
}
// Each name has an element of its own for as long as it is wanted, so that it fades and does not jump. How wide it is
// is measured on a canvas of our own: the page's layout is never asked.
let turn = 0;   // (one name a frame is looked at, in turn, for the ground)
const names = new Map();   // peer id -> { el, text, width, far, x, y, w, h, state, seen, peer }
const wanted = [], ruler = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
// the names' size goes by the window's height; far ones are smaller and a little paler
const SIZE = { share: 0.0135, least: 12, most: 20, far: 0.8, pale: 0.8 };
function nameOf(p, tt, big) {
    let l = names.get(p.id);
    if (!l) {
        l = { el: document.createElement("div"), text: "", width: 0, size: 0, far: false, state: { line: -1 }, seen: tt, out: tt };
        l.el.style.opacity = 0; tags.appendChild(l.el); names.set(p.id, l);
    }
    const far = p.dist > 1000, text = `${nameText(p.name)} · ${p.dist < 1000 ? Math.round(p.dist / 10) * 10 + " m" : (p.dist / 1000).toFixed(1) + " km"}`;
    const size = Math.round(far ? big * SIZE.far : big);
    if (text !== l.text || size !== l.size) {
        if (size !== l.size) l.el.style.fontSize = size + "px";
        l.el.textContent = l.text = text; l.size = size;
        ruler.font = `600 ${size}px Barlow, sans-serif`;
        l.width = ruler.measureText(text).width;
    }
    l.far = far; l.w = l.width + 8; l.h = size + 4; l.peer = p; l.seen = tt;
    return l;
}
const _size = new THREE.Vector2(), own = [{ left: 0, right: 0, top: 0, bottom: 0 }], none = [];
// the screen's box round our own aircraft, seen from outside (none from the cockpit)
function ownBox(w, h) {
    if (!plane.visible || camera.position.distanceTo(plane.position) < 7) return none;
    const b = own[0];
    b.left = b.top = 1e9; b.right = b.bottom = -1e9;
    // (the wing's tips, the nose, the tail's top and bottom, the wheels)
    for (const [x, y, z] of [[-5.4, 0.8, -0.6], [5.4, 0.8, -0.6], [0, 0, -4], [0, 1.8, 4.6], [-1.6, 0.3, 4.6], [1.6, 0.3, 4.6], [-1.3, -1.6, 0], [1.3, -1.6, 0]]) {
        _v.set(x, y, z).applyQuaternion(plane.quaternion).add(plane.position).project(camera);
        if (_v.z > 1) return none;
        const sx = (_v.x + 1) / 2 * w, sy = (1 - _v.y) / 2 * h;
        b.left = Math.min(b.left, sx); b.right = Math.max(b.right, sx); b.top = Math.min(b.top, sy); b.bottom = Math.max(b.bottom, sy);
    }
    return own;
}
// names over the near ones in view: placed so that none lies on another (net/labels.js)
function nameFrame(here, tt) {
    renderer.getSize(_size);
    const w = _size.x, h = _size.y, big = Math.max(SIZE.least, Math.min(SIZE.most, h * SIZE.share));
    wanted.length = 0;
    for (const p of here) {
        if (wanted.length >= FAR.tags * 3) break;
        if (p.dist > FAR.tag || p.clear < 1) continue;
        _v.set(p.pos[0], p.pos[1] + 2.6 - dropAt(p.view), p.pos[2]).project(camera);
        if (_v.z > 1 || Math.abs(_v.x) > 0.98 || Math.abs(_v.y) > 0.98) continue;
        // (a name just come into view is looked at at once, not written over a hill until its turn)
        if (p.behind === undefined) p.behind = hidden(p);
        const l = nameOf(p, tt, big);
        l.x = (_v.x + 1) / 2 * w; l.y = (1 - _v.y) / 2 * h;
        if (p.behind) { if (l.state.line !== -1) { l.state.line = -1; l.state.since = tt; } continue; }
        wanted.push(l);
    }
    if (here.length) { const p = here[turn++ % Math.min(here.length, FAR.tags * 3)]; if (p && p.dist <= FAR.tag) p.behind = hidden(p); }
    placeNames(wanted, w < 900 ? Math.min(4, FAR.tags) : FAR.tags, tt, ownBox(w, h));
    for (const [id, l] of names) {
        // (out of view or gone: faded, and after a moment taken away)
        const on = l.seen === tt && l.state.line >= 0 && !l.peer.behind;
        if (l.seen !== tt && tt - l.seen > 0.4) { l.el.remove(); names.delete(id); continue; }
        l.el.style.opacity = on ? (l.far ? SIZE.pale : 1) : 0;
        if (l.seen === tt) {
            // (left out: it keeps to the line it was on while it fades)
            if (l.state.line >= 0) l.line = l.state.line;
            l.el.style.transform = `translate(${l.x.toFixed(1)}px, ${(l.y - (l.line || 0) * l.h).toFixed(1)}px) translate(-50%, -100%)`;
        }
    }
}
function noNames() { for (const l of names.values()) l.el.remove(); names.clear(); }

const here = [];
// fewer real models while frames run long (never fewer than two, so that a wingman stays an aircraft), back up to the
// tier's number when they are short again
const PACE = { avg: 1 / 60, at: 0, last: 0, less: 0 };
function paced(most, tt) {
    const dt = tt - PACE.last; PACE.last = tt;
    if (dt > 0 && dt < 0.25) PACE.avg += (dt - PACE.avg) * 0.05;
    if (tt - PACE.at > 3) {
        if (PACE.avg > 0.025 && PACE.less < most - 2) { PACE.less++; PACE.at = tt; }
        else if (PACE.avg < 0.0205 && PACE.less > 0) { PACE.less--; PACE.at = tt; }
    }
    return Math.max(0, most - PACE.less);
}

// one frame: peers put where they are at server time T, then drawn. me: our own aircraft's place; show: names on
export function viewFrame(peers, T, me, tt, show) {
    here.length = 0; DOTS.length = 0;
    for (const p of peers.values()) {
        if (!p.at(T, frame, frameNo)) { p.dist = Infinity; continue; }
        p.settle(groundAt);
        p.dist = Math.hypot(p.pos[0] - me.x, p.pos[1] - me.y, p.pos[2] - me.z);
        const c = Math.max(0, Math.min(1, (p.dist - CLEAR[0]) / (CLEAR[1] - CLEAR[0])));
        p.clear = c * c * (3 - 2 * c);
        p.view = Math.hypot(p.pos[0] - camera.position.x, p.pos[1] - camera.position.y, p.pos[2] - camera.position.z);
        const h = toHome(p.pos[0], p.pos[2]);
        DOTS.push({ x: p.pos[0], z: p.pos[2], hx: h && h.x, hz: h && h.z, name: p.name });
        here.push(p);
    }
    here.sort((a, b) => a.view - b.view);
    OTHER_CRAFT.length = 0;
    for (const p of here) {
        if (OTHER_CRAFT.length === 3 || p.view > 800) break;
        if (p.alpha > 0 && p.clear > 0) OTHER_CRAFT.push({ pos: (p.at3 ||= new THREE.Vector3()).fromArray(p.pos), q: (p.turn ||= new THREE.Quaternion()).fromArray(p.q), span: (AC[p.plane] || AC.runner).air?.span ?? 1, k: p.alpha * p.clear });
    }

    // which of them get a model: the nearest, as many as the tier allows; who has one keeps it until another is
    // clearly nearer
    const allowed = VIEW_LIMIT.models ?? paced(MODELS[tier()] ?? MODELS.high, tt);
    const held = new Map();
    for (const m of models) if (m.peer) held.set(m.peer.id, m);
    for (const p of here) {
        p.drawn = false;
        if (p.view < FAR.fetch && AC[p.plane] && p.asked !== p.plane) { p.asked = p.plane; wantAsset(modelId(p.plane, 1)); }
        p.rank = p.view * (held.has(p.id) ? 0.7 : 1);
    }
    const chosen = here.filter(p => p.view < FAR.model && p.alpha === 1 && p.clear > 0).sort((a, b) => a.rank - b.rank).slice(0, allowed);
    const ids = new Set(chosen.map(p => p.id));
    for (const m of models) if (m.peer && (!ids.has(m.peer.id) || !chosen.includes(m.peer))) m.peer = null;
    for (const p of chosen) {
        let m = models.find(x => x.peer === p);
        // (full close by, the far copy beyond; half as far again before it changes back)
        const full = p.view < FAR.full * (m && m.full ? 1.5 : 1);
        if (full && !rigFor(p.plane)) wantAsset(modelId(p.plane));
        const key = keyOf(p, full);
        if (!m || m.key !== key) {
            let next = models.find(x => !x.peer && x.key === key);
            if (!next) {
                let T = templates.get(key);
                if (!T && tt - madeAt > EVERY) { T = template(p, full); if (T) { templates.set(key, T); madeAt = tt; VIEW_LIMIT.made++; } }
                if (T) { next = make(key, full, T); models.push(next); }
            }
            // (until the right one is there: the one it has, or a free far copy, or the simple shape)
            if (!next && !m) next = models.find(x => !x.peer && x.key === keyOf(p, false));
            if (next) { if (m) m.peer = null; m = next; m.peer = p; }
        }
        if (!m) continue;
        p.drawn = true; m.used = tt;
        m.group.position.fromArray(p.pos); m.group.quaternion.fromArray(p.q); m.group.scale.setScalar(p.clear);
        pose(m, p);
        if (m.full) for (const c of m.group.children) c.castShadow = VIEW_LIMIT.shadows && !m.discs.includes(c);
    }
    for (const m of models) m.group.visible = !!m.peer;
    if (models.length > POOL) {
        let old = -1;
        for (let i = 0; i < models.length; i++) if (!models[i].peer && (old < 0 || models[i].used < models[old].used)) old = i;
        if (old >= 0) { drop(models[old]); models.splice(old, 1); }
    }
    trim();

    let ns = 0, nl = 0;
    for (const p of here) {
        if (!p.drawn && p.clear > 0 && p.view < FAR.shape && ns < CAP) {
            _m.compose(_p.fromArray(p.pos), _q.fromArray(p.q), _s.setScalar(p.clear * p.alpha * Math.min(1, (FAR.shape - p.view) / 2000)));
            shapes.setMatrixAt(ns, _m); shapes.setColorAt(ns, _c.copy(lin((AC[p.plane] || AC.runner).paint)).lerp(HAZY, 0.55)); ns++;
        }
        if (p.view > FAR.light && nl < CAP) {
            // a point a few pixels wide however far, flashing with its strobes
            const flash = (tt + p.id * 0.37) % 1.3 < 0.12 ? 1.8 : 1;
            const k = p.view * 0.0008 * flash * p.alpha * Math.min(1, (p.view - FAR.light) / 600);
            _m.makeScale(k, k, k).setPosition(p.pos[0], p.pos[1] + 1, p.pos[2]);
            lights.setMatrixAt(nl, _m); nl++;
        }
    }
    shapes.count = ns; lights.count = nl;
    for (const m of [shapes, lights]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor && m === shapes) m.instanceColor.needsUpdate = true; }

    if (show) nameFrame(here, tt); else noNames();
}
// for tests and ?stats
export const viewInfo = () => ({ here: here.length, models: models.filter(m => m.peer).length, shapes: shapes ? shapes.count : 0, lights: lights ? lights.count : 0, full: models.filter(m => m.peer && m.full).length, made: VIEW_LIMIT.made, pool: models.length });

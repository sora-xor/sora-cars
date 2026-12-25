import * as THREE from 'three';
import { CAR_PARTS, partDetached } from '../drive/damage';
import { Face } from '../drive/impact';
import type { CarBody } from '../drive/parts';
import type { CarModel } from './car';
import { originalIndexCount } from './detail-levels';

/** Draws what a crash did to a car: crushed bodywork, panels swinging on what is left of their mounts, wheels knocked
 * out of line, and the body rocking on its springs. It reads the driving model's CarBody (drive/parts.ts) and works on
 * any car model whose sprung shell is a `Body` group in car space (metres, +z ahead, +x to the driver's left, ground at
 * y = 0). Nothing here feeds back into the race.
 */

/** The shell's outline in car space, taken from the model itself. */
export interface Shell { readonly front: number; readonly rear: number; readonly side: number }

const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
/** Depth along a face from its three stations: flat across the outer thirds' centres, eased between them. */
function profile(a: number, b: number, c: number, t: number): number {
  return t < 0 ? b + (a - b) * smooth(-t * 1.5) : b + (c - b) * smooth(t * 1.5);
}
/** How far the metal `inside` a pushed face moves with it: all of it at the face, none past the folded length. The
 * length grows with the depth, so that folds never pass through each other. */
function give(depth: number, inside: number, soft: number): number {
  const length = soft + 2.2 * depth, t = 1 - inside / length;
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t;
}

type Move = (x: number, y: number, z: number, out: THREE.Vector3) => boolean;
/** The planes `front` to `right` bound what the crash cannot have reached. */
type Field = Move & { readonly front: number; readonly rear: number; readonly left: number; readonly right: number };
/** Depths below this (m) do not show. */
const VISIBLE = 0.004;

/** The crash as a displacement of the body: `field(x, y, z, out)` writes where that point of the car went, and tells
 * whether it moved. It runs over a few hundred thousand vertices, so it allocates nothing. */
function dentField(crush: readonly number[], shell: Shell): Field {
  const half = shell.side, length = (shell.front - shell.rear) / 2, middle = (shell.front + shell.rear) / 2;
  const deepest = (face: Face) => Math.max(crush[face]!, crush[face + 1]!, crush[face + 2]!);
  const reach = (depth: number, soft: number) => depth < VISIBLE ? -Infinity : soft + 2.2 * depth;
  // Everything between these planes is untouched: behind the folded nose, ahead of the folded tail, inside the doors.
  const front = shell.front - reach(deepest(Face.Front), 0.5), rear = shell.rear + reach(deepest(Face.Rear), 0.5);
  const left = half - reach(deepest(Face.Left), 0.22), right = -half + reach(deepest(Face.Right), 0.22);
  const field: Move = (x, y, z, out) => {
    out.set(x, y, z);
    if (z < front && z > rear && x < left && x > right) return false;
    let dx = 0, dy = 0, dz = 0;
    // The structure is at bumper and sill height; the roof stays put on its pillars.
    const low = 1 - 0.75 * smooth((y - 0.72) / 0.5);
    if (z >= front || z <= rear) for (let end = 0; end < 2; end++) {
      const face = end ? Face.Rear : Face.Front, inside = end ? z - shell.rear : shell.front - z;
      if (end ? z > rear : z < front) continue;
      const across = Math.max(-1, Math.min(1, x / half));
      // Stations run from the driver's left, which is +x here.
      const depth = profile(crush[face]!, crush[face + 1]!, crush[face + 2]!, -across);
      if (depth < VISIBLE) continue;
      const pushed = give(depth, inside, 0.5), metal = depth * pushed;
      if (metal <= 0) continue;
      // Creases run across the push: along the car they are uneven only from side to side, so the metal keeps its order.
      dz += (end ? 1 : -1) * metal * low * (1 + 0.13 * Math.sin(9.1 * x + 4.3 * y) + 0.07 * Math.sin(23 * x + 11 * y));
      // Bonnet and boot lid fold up in the middle of the crushed length; the flanks bulge.
      const fold = smooth(inside / (0.35 + depth)) * Math.sqrt(pushed);
      dy += depth * 0.5 * fold * smooth((y - 0.55) / 0.3) * (1 - smooth((y - 1) / 0.25)) - metal * 0.12 * (1 - smooth((y - 0.4) / 0.3))
        + metal * (0.09 * Math.sin(13.7 * z + 3.1 * x + 2.1) + 0.05 * Math.sin(29 * z - 17 * x));
      dx += Math.sign(x) * depth * 0.14 * fold * smooth((Math.abs(across) - 0.6) / 0.4) + metal * 0.07 * Math.sin(15.3 * z + 6.7 * y);
    }
    if (x >= left || x <= right) for (let side = 0; side < 2; side++) {
      const face = side ? Face.Right : Face.Left;
      if (side ? x > right : x < left) continue;
      const depth = profile(crush[face]!, crush[face + 1]!, crush[face + 2]!, -Math.max(-1, Math.min(1, (z - middle) / length)));
      if (depth < VISIBLE) continue;
      const metal = depth * give(depth, Math.max(0, side ? half + x : half - x), 0.22);
      if (metal <= 0) continue;
      const crumple = metal * (0.2 * Math.sin(8.3 * z + 5.9 * y) + 0.1 * Math.sin(21 * z - 13 * y));
      dx += ((side ? 1 : -1) * metal + crumple) * low;
      dy += crumple * 0.35;
    }
    out.set(x + dx, y + dy, z + dz);
    return dx !== 0 || dy !== 0 || dz !== 0;
  };
  return Object.assign(field, { front, rear, left, right });
}
/** Where the crash moved a point of the body. `out` receives the point; true if it moved. */
export function dentPoint(crush: readonly number[], shell: Shell, x: number, y: number, z: number, out: THREE.Vector3): boolean {
  return dentField(crush, shell)(x, y, z, out);
}

/** A surface's vertices as the crash left them, kept for the car's life so that a second hit rewrites the same buffers. */
interface Dented { readonly position: THREE.BufferAttribute; readonly normal: THREE.BufferAttribute | null; moved: boolean }
type Attribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
const plain = (attribute: Attribute) => {
  if (attribute instanceof THREE.BufferAttribute && attribute.array instanceof Float32Array && attribute.itemSize === 3 && !attribute.normalized) return attribute.array;
  const array = new Float32Array(attribute.count * 3);
  for (let i = 0; i < attribute.count; i++) { array[i * 3] = attribute.getX(i); array[i * 3 + 1] = attribute.getY(i); array[i * 3 + 2] = attribute.getZ(i); }
  return array;
};
const at = new THREE.Vector3(), px = new THREE.Vector3(), py = new THREE.Vector3(), pz = new THREE.Vector3();
const STEP = 0.004;

/** Vertices between two looks at the clock. */
const SLICE = 512;
/** Moves a surface's vertices by the crash, into `into` or new buffers, a slice at a time. */
interface Denting {
  /** Work until the clock reaches `until`, one slice at least; true once all of it is done. */
  run(until: number): boolean;
  /** The surface then; null while no hit has reached it. */
  dented: Dented | null;
}
function denting(source: THREE.BufferGeometry, field: Field, offset: THREE.Vector3 | null, into: Dented | null): Denting {
  const position = source.getAttribute('position'), normal = source.getAttribute('normal') as Attribute | undefined;
  const ox = offset?.x ?? 0, oy = offset?.y ?? 0, oz = offset?.z ?? 0;
  let from: Float32Array, facing: Float32Array | undefined, points: Float32Array, normals: Float32Array | undefined, next = -1, moved = false;
  /** Copies the whole surface to start from; false if the crash is nowhere near it. */
  const begin = (): boolean => {
    if (!position || position.itemSize !== 3) return false;
    if (!source.boundingBox) source.computeBoundingBox();
    const { min, max } = source.boundingBox!;
    if (!into && max.z + oz < field.front && min.z + oz > field.rear && max.x + ox < field.left && min.x + ox > field.right) return false;
    from = plain(position); facing = normal && plain(normal);
    points = into ? into.position.array as Float32Array : new Float32Array(from.length);
    normals = into ? into.normal?.array as Float32Array | undefined : facing && new Float32Array(facing.length);
    points.set(from); if (normals && facing) normals.set(facing);
    return true;
  };
  const slice = (start: number, end: number): void => {
    for (let i = start; i < end; i += 3) {
      const x = from[i]! + ox, y = from[i + 1]! + oy, z = from[i + 2]! + oz;
      if (!field(x, y, z, at)) continue;
      moved = true;
      points[i] = at.x - ox; points[i + 1] = at.y - oy; points[i + 2] = at.z - oz;
      if (!normals) continue;
      // Tangent vectors move with the metal; the normal follows them (the cofactors of the field's gradient).
      field(x + STEP, y, z, px); field(x, y + STEP, z, py); field(x, y, z + STEP, pz);
      const ax = px.x - at.x, ay = px.y - at.y, az = px.z - at.z, bx = py.x - at.x, by = py.y - at.y, bz = py.z - at.z;
      const cx = pz.x - at.x, cy = pz.y - at.y, cz = pz.z - at.z, nx = facing![i]!, ny = facing![i + 1]!, nz = facing![i + 2]!;
      const sx = (by * cz - bz * cy) * nx + (cy * az - cz * ay) * ny + (ay * bz - az * by) * nz;
      const sy = (bz * cx - bx * cz) * nx + (cz * ax - cx * az) * ny + (az * bx - ax * bz) * nz;
      const sz = (bx * cy - by * cx) * nx + (cx * ay - cy * ax) * ny + (ax * by - ay * bx) * nz;
      const size = Math.sqrt(sx * sx + sy * sy + sz * sz);
      if (size > 1e-12) { normals[i] = sx / size; normals[i + 1] = sy / size; normals[i + 2] = sz / size; }
    }
  };
  return {
    dented: into,
    run(until) {
      if (next < 0) { if (!begin()) return true; next = 0; }
      while (next < from.length) {
        slice(next, next = Math.min(from.length, next + SLICE * 3));
        if (next < from.length && performance.now() >= until) return false;
      }
      // What is on screen changes only now.
      if (into) { into.position.needsUpdate = true; if (into.normal) into.normal.needsUpdate = true; into.moved = moved; }
      else if (moved) this.dented = { position: new THREE.BufferAttribute(points, 3), normal: normals ? new THREE.BufferAttribute(normals, 3) : null, moved };
      return true;
    },
  };
}
/** The source drawn with its dented vertices, sharing everything the crash does not change. */
function wear(source: THREE.BufferGeometry, dented: Dented): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
  geometry.setAttribute('position', dented.position);
  if (dented.normal) geometry.setAttribute('normal', dented.normal);
  geometry.setIndex(source.index);
  followDraw(source, geometry);
  // Metal moves inward and up a little, so the source's bounds, eased, still hold.
  if (!source.boundingSphere) source.computeBoundingSphere();
  geometry.boundingSphere = source.boundingSphere!.clone(); geometry.boundingSphere.radius += 0.2;
  // A car that loses a panel shows another view of the same vertices, which may not have been measured.
  if (!source.boundingBox) source.computeBoundingBox();
  geometry.boundingBox = source.boundingBox!.clone().expandByScalar(0.2);
  return geometry;
}
/** Free a dented copy's own buffers. Three would drop the shared ones too, and upload them again for every other car. */
function unwear(geometry: THREE.BufferGeometry): void {
  for (const name of Object.keys(geometry.attributes)) if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
  geometry.setIndex(null); geometry.dispose();
}
/** Copy a geometry with its vertices moved by the crash. `offset` places a part whose vertices are not in car space (a
 * panel centred on itself). Null if the crash did not reach it. */
export function dentGeometry(source: THREE.BufferGeometry, crush: readonly number[], shell: Shell, offset?: THREE.Vector3): THREE.BufferGeometry | null {
  const work = denting(source, dentField(crush, shell), offset ?? null, null);
  work.run(Infinity);
  return work.dented && wear(source, work.dented);
}
/** Draw the same triangles as the source: its groups, or its full level of detail. */
function followDraw(source: THREE.BufferGeometry, geometry: THREE.BufferGeometry): void {
  geometry.clearGroups();
  for (const { start, count, materialIndex } of source.groups) geometry.addGroup(start, count, materialIndex);
  if (geometry.index !== source.index) geometry.setIndex(source.index);
  const full = source.index ? originalIndexCount(source.index) : source.getAttribute('position').count;
  // An index with appended detail levels draws its first, complete one; a view that draws a run keeps its run.
  const own = source.drawRange.count < full && source.drawRange.start + source.drawRange.count <= full;
  geometry.setDrawRange(own ? source.drawRange.start : 0, own ? source.drawRange.count : source.groups.length ? Infinity : full);
}

/** How each panel hangs once its mounts have started to go. */
interface Hinge {
  /** Where the panel still holds, as a share of its bounds from its low corner (x, y, z). */
  readonly pivot: readonly [number, number, number];
  readonly axis: 'x' | 'y' | 'z';
  /** Resting angle, how much the air at 40 m/s adds, and how far road shake moves it (rad). */
  readonly rest: number; readonly air: number; readonly shake: number; readonly limit: number;
}
const HINGES: Readonly<Record<string, Hinge>> = {
  'front-plate': { pivot: [1, 1, 0.5], axis: 'z', rest: 0.7, air: 0, shake: 0.25, limit: 1.4 },
  'front-bumper': { pivot: [1, 0.5, 0.5], axis: 'z', rest: 0.13, air: 0.02, shake: 0.03, limit: 0.2 },
  'headlight-left': { pivot: [0.5, 1, 0.5], axis: 'x', rest: 0.3, air: 0.1, shake: 0.12, limit: 0.7 },
  'headlight-right': { pivot: [0.5, 1, 0.5], axis: 'x', rest: 0.3, air: 0.1, shake: 0.12, limit: 0.7 },
  // The bonnet is hinged at the windscreen: air gets under its front edge and stands it up.
  hood: { pivot: [0.5, 0.5, 0], axis: 'x', rest: -0.08, air: -0.55, shake: 0.07, limit: 1.05 },
  'rear-plate': { pivot: [0, 1, 0.5], axis: 'z', rest: -0.7, air: 0, shake: 0.25, limit: 1.4 },
  'rear-bumper': { pivot: [0, 0.5, 0.5], axis: 'z', rest: -0.13, air: -0.02, shake: 0.03, limit: 0.2 },
  trunk: { pivot: [0.5, 1, 1], axis: 'x', rest: 0.16, air: -0.05, shake: 0.14, limit: 0.7 },
  'mirror-left': { pivot: [0, 0, 0.5], axis: 'z', rest: -0.9, air: 0, shake: 0.3, limit: 1.4 },
  'mirror-right': { pivot: [1, 0, 0.5], axis: 'z', rest: 0.9, air: 0, shake: 0.3, limit: 1.4 },
  'door-left': { pivot: [0.5, 0.5, 1], axis: 'y', rest: -0.16, air: 0.08, shake: 0.12, limit: 0.9 },
  'door-right': { pivot: [0.5, 0.5, 1], axis: 'y', rest: 0.16, air: -0.08, shake: 0.12, limit: 0.9 },
};

/** Time for denting in one frame (ms), shared by every car: two cars always crash at once, and a crash is the worst
 * moment to drop a frame. What shows most, the paint and the decals on it, comes first on every car. A frame that is
 * nearly full already gives less: whatever is left up to DENT_FULL, and never under DENT_LEAST, so the work still ends. */
const DENT_BUDGET = 4, DENT_LEAST = 2, DENT_FULL = 13;
/** Main-thread time of the last frames without their denting, eased (ms), and the denting in the one being drawn. */
let plainFrame = NaN, spent = 0;
/** The world reports how long each frame took it to draw. A stall (a tab coming back, a shader) is not a habit. */
export function dentRoom(drawn: number): void {
  const own = Math.min(40, Math.max(0, drawn - spent)); spent = 0;
  plainFrame = Number.isNaN(plainFrame) ? own : plainFrame + (own - plainFrame) * 0.2;
}
const dentBudget = () => Number.isNaN(plainFrame) ? DENT_BUDGET : Math.max(DENT_LEAST, Math.min(DENT_BUDGET, DENT_FULL - plainFrame));
/** What is left of it in this frame, and how many cars are still to share it; the cars that had paint, or anything at
 * all, waiting when the last frame ended, and those that do so far in this one. */
const frame = { time: NaN, left: 0, turns: 1, paint: 0, next: { paint: 0, any: 0 } };
function startFrame(now: number): void {
  if (frame.time === now) return;
  const { paint, any } = frame.next;
  Object.assign(frame, { time: now, left: dentBudget(), paint, turns: paint || any, next: { paint: 0, any: 0 } });
}
/** A surface with fewer vertices than this lies on the paint (a decal, a badge) and costs next to nothing. */
const SMALL = 3000;

/** The dents of one panel that hangs or flies. It leaves the car in the shape it hung in. */
interface PanelDents {
  readonly parts: { mesh: THREE.Mesh; readonly source: THREE.BufferGeometry; readonly offset: THREE.Vector3; view: THREE.BufferGeometry | null }[];
  /** The crush its parts show, and the one being worked out with the parts done so far. */
  key: string; next: string; made: (Dented | null)[];
  freed: boolean;
}
interface LoosePanel { readonly mount: THREE.Group; readonly piece: THREE.Object3D; readonly home: THREE.Vector3; readonly hinge: Hinge; angle: number; rate: number; phase: number }
/** The body's own geometry flag for the render passes that share draws between undamaged cars. */
const OWN_GEOMETRY = 2 ** 30;
const WHEELS = ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'] as const;

export interface CarDamageView {
  /** Pose this frame's damage, in place of the model's own setDamage. Call after its animate, which sets the steering. */
  update(body: CarBody | undefined, detached: number, speed: number, time: number, reduced: boolean): void;
  /** Rock the body on its springs: the car's change of velocity (m/s) to its left and ahead. */
  jolt(left: number, ahead: number): void;
  /** The panel as it hangs or sits now, dented, for the crash effects to throw. Its `userData.release` frees it. */
  take(bit: number): { object: THREE.Object3D; size: number } | null;
  reset(): void;
  dispose(): void;
}

export function createCarDamage(model: CarModel): CarDamageView {
  const group = model.group, shell = group.getObjectByName('Body');
  const wheels = WHEELS.map(name => group.getObjectByName(name)).map(wheel => wheel && { wheel, z: wheel.position.z, x: wheel.position.x, lean: wheel.rotation.z });
  const rest = { y: shell?.position.y ?? 0 };
  /** Dented vertices by the source's own (a surface and its view without a panel share them), with the crush they show;
   * each source geometry's dented view; and the way back from it. */
  const shapes = new Map<unknown, { dented: Dented | null; key: string }>(), views = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  const sources = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
  const loose = new Map<number, LoosePanel>(), left = new Map<number, THREE.Matrix4>();
  /** Dents of the panels still on the car or just off it, by bit; and of those thrown before theirs were worked out. */
  const panelDents = new Map<number, PanelDents>(), thrown: { dents: PanelDents; field: Field; key: string }[] = [];
  /** The surface being worked on. It is finished before any other, even if the car is hit again meanwhile. */
  let job: { work: Denting; paint: boolean; done(): void } | null = null;
  let outline: Shell | null = null, field: Field | null = null, crushKey = '', crush: number[] = [], shown = '', dented = false, pending = false, lastTime = -Infinity, rocking = false;
  const sway = { pitch: 0, pitchRate: 0, roll: 0, rollRate: 0, heave: 0, heaveRate: 0 };

  const painted = (mesh: THREE.Mesh) => /primary|paint/i.test(`${mesh.name} ${(Array.isArray(mesh.material) ? mesh.material[0] : mesh.material)?.name ?? ''}`);
  function measure(): Shell {
    if (outline) return outline;
    const bounds = new THREE.Box3(), one = new THREE.Box3();
    // The painted shell sets the outline: mirrors and lips stand outside it.
    for (const mesh of panels()) {
      if (!painted(mesh)) continue;
      const source = sourceOf(mesh);
      bounds.union(one.setFromBufferAttribute(source.getAttribute('position') as THREE.BufferAttribute));
    }
    if (bounds.isEmpty()) bounds.set(new THREE.Vector3(-0.81, 0, -1.95), new THREE.Vector3(0.81, 1.3, 1.95));
    return outline = { front: bounds.max.z, rear: bounds.min.z, side: Math.min(0.9, bounds.max.x) };
  }
  /** The shell's own meshes: everything in car space, not the driver or a hanging panel. */
  function panels(): THREE.Mesh[] {
    return (shell?.children ?? []).filter((child): child is THREE.Mesh => child instanceof THREE.Mesh && child.type === 'Mesh'
      && child.position.lengthSq() === 0 && child.quaternion.w === 1 && child.scale.x === 1);
  }
  const sourceOf = (mesh: THREE.Mesh) => sources.get(mesh.geometry) ?? mesh.geometry;
  function forget(): void {
    for (const mesh of panels()) mesh.geometry = sourceOf(mesh);
    for (const view of views.values()) unwear(view);
    views.clear(); shapes.clear(); dented = pending = false; job = field = null; thrown.length = 0;
    for (const dents of panelDents.values()) free(dents);
    panelDents.clear();
  }
  /** Show each surface with the dents worked out for it so far. */
  function show(mesh: THREE.Mesh): void {
    const source = sourceOf(mesh), shape = shapes.get(source.getAttribute('position'))?.dented;
    if (!shape?.moved) { mesh.geometry = source; return; }
    let view = views.get(source);
    if (view) followDraw(source, view);
    else { view = wear(source, shape); views.set(source, view); sources.set(view, source); }
    mesh.geometry = view; dented = true;
  }
  /** Bring the surfaces up to the latest crush: `all` at once, or within this car's share of the frame (one slice at
   * least, so that every car gets there). */
  function dent(now: number, all: boolean): void {
    startFrame(now);
    job ??= nextJob();
    const started = performance.now(), yields = () => !all && frame.paint > 0 && !job?.paint, late = yields();
    const until = all ? Infinity : late ? started : started + frame.left / Math.max(1, frame.turns);
    while (job) {
      if (!job.work.run(until)) break;
      const { done } = job; job = null; done(); job = nextJob();
      if (yields() || performance.now() >= until) break;
    }
    pending = job !== null;
    if (all) return;
    const took = performance.now() - started; spent += took;
    frame.left = Math.max(0, frame.left - took); if (!late) frame.turns--;
    if (job) { frame.next.any++; if (job.paint) frame.next.paint++; }
  }
  /** The next surface out of date: the paint and what lies on it, the panels in the air and on their last mounts, then
   * the rest from small to large, with the cabin at the end. */
  function nextJob(): typeof job {
    if (!crushed()) return null;
    const now = field ??= dentField(crush, measure()), size = (mesh: THREE.Mesh) => sourceOf(mesh).getAttribute('position')?.count ?? 0;
    const rank = (mesh: THREE.Mesh) => painted(mesh) ? 0 : /interior/i.test(mesh.name) ? 3 : size(mesh) < SMALL ? 1 : 2;
    const stale = panels().filter(mesh => shapes.get(sourceOf(mesh).getAttribute('position'))?.key !== crushKey)
      .sort((a, b) => rank(a) - rank(b) || size(a) - size(b));
    if (stale.length && rank(stale[0]!) < 2) return shellJob(stale[0]!, now, true);
    for (; thrown.length; thrown.shift()) { const next = panelJob(thrown[0]!.dents, thrown[0]!.field, thrown[0]!.key); if (next) return next; }
    for (const [bit, panel] of loose) { const next = panelJob(panelDents.get(bit)!, now, crushKey, () => seat(panel)); if (next) return next; }
    return stale.length ? shellJob(stale[0]!, now, false) : null;
  }
  function shellJob(mesh: THREE.Mesh, at: Field, paint: boolean): typeof job {
    const attribute = sourceOf(mesh).getAttribute('position'), key = crushKey, work = denting(sourceOf(mesh), at, null, shapes.get(attribute)?.dented ?? null);
    return { work, paint, done() {
      shapes.set(attribute, { dented: work.dented, key });
      for (const other of panels()) if (sourceOf(other).getAttribute('position') === attribute) show(other);
    } };
  }
  /** A panel's parts are worked out one by one and shown together, so that its layers never come apart. */
  function panelJob(dents: PanelDents, at: Field, key: string, shown?: () => void): typeof job {
    if (dents.freed || dents.key === key || !dents.parts.length) return null;
    if (dents.next !== key) { dents.next = key; dents.made = []; }
    const { made, parts } = dents, part = parts[made.length]!, work = denting(part.source, at, part.offset, null);
    return { work, paint: false, done() {
      made.push(work.dented);
      if (dents.freed || made.length < parts.length) return;
      dents.key = key;
      parts.forEach((entry, i) => {
        if (entry.view) unwear(entry.view);
        entry.view = made[i] ? wear(entry.source, made[i]!) : null; entry.mesh.geometry = entry.view ?? entry.source;
      });
      shown?.();
    } };
  }
  /** Give a panel just taken off the shell the dents it already hung with; newer ones follow. */
  function dentPanel(bit: number, object: THREE.Object3D): PanelDents {
    const meshes = object.children.filter((child): child is THREE.Mesh => child instanceof THREE.Mesh);
    let dents = panelDents.get(bit);
    if (dents && dents.parts.length !== meshes.length) { free(dents); dents = undefined; }
    if (!dents) panelDents.set(bit, dents = { key: '', next: '', made: [], freed: false, parts: meshes.map(mesh => {
      const offset = object.position.clone().add(mesh.position); offset.y -= rest.y;
      return { mesh, source: mesh.geometry, offset, view: null };
    }) });
    dents.parts.forEach((part, i) => { part.mesh = meshes[i]!; part.mesh.geometry = part.view ?? part.source; });
    pending ||= crushed();
    return dents;
  }
  function free(dents: PanelDents): void {
    dents.freed = true;
    for (const part of dents.parts) if (part.view) { unwear(part.view); part.view = null; }
  }
  const crushed = () => crush.some(depth => depth >= VISIBLE);
  /** Hang a panel by its hinge, which moves with the metal. */
  function seat({ mount, piece, home, hinge }: LoosePanel): void {
    piece.removeFromParent(); piece.position.copy(home); piece.updateMatrixWorld(true);
    const { min, max } = new THREE.Box3().setFromObject(piece), [x, y, z] = hinge.pivot;
    mount.position.set(THREE.MathUtils.lerp(min.x, max.x, x), THREE.MathUtils.lerp(min.y, max.y, y), THREE.MathUtils.lerp(min.z, max.z, z));
    piece.position.sub(mount.position); mount.add(piece);
  }
  function hang(bit: number): void {
    const hinge = HINGES[CAR_PARTS[bit]!.id], made = hinge && shell && model.breakPart?.(bit);
    if (!made) return;
    const piece = made.object;
    if (new THREE.Box3().setFromObject(piece).isEmpty()) return;
    dentPanel(bit, piece);
    // Its place in the body, less the stance that the body group already carries.
    piece.position.y -= rest.y;
    const mount = new THREE.Group(), panel: LoosePanel = { mount, piece, home: piece.position.clone(), hinge, angle: 0, rate: 0, phase: bit * 1.7 };
    mount.name = `Loose ${CAR_PARTS[bit]!.id}`; seat(panel);
    // Drawn in whatever passes the shell is drawn in.
    const layers = panels()[0]?.layers.mask;
    if (layers !== undefined) mount.traverse(part => { part.layers.mask = layers; });
    shell!.add(mount);
    loose.set(bit, panel);
  }
  function drop(bit: number): void {
    const panel = loose.get(bit);
    if (!panel) return;
    // Where it hung, in the car's frame, for the panel that is about to be thrown from there.
    const { mount, piece } = panel;
    mount.updateMatrix(); piece.updateMatrix(); shell!.updateMatrix();
    left.set(bit, new THREE.Matrix4().multiplyMatrices(shell!.matrix, mount.matrix).multiply(piece.matrix));
    mount.removeFromParent(); loose.delete(bit);
  }
  const quiet = () => { Object.assign(sway, { pitch: 0, pitchRate: 0, roll: 0, rollRate: 0, heave: 0, heaveRate: 0 }); };

  return {
    update(body, detached, speed, time, reduced) {
      const mask = body?.loose ?? 0, key = body ? body.crush.map(depth => Math.round(depth * 100)).join() : '';
      const now = Number.isFinite(time) ? time : 0, gone = detached + mask, parts = `${detached} ${mask}`;
      const elapsed = now - lastTime, dt = Math.min(0.05, Math.max(0, elapsed));
      let jumped = elapsed < 0 || elapsed > 0.5;
      lastTime = now;
      if (key !== crushKey) {
        // Dents change by the centimetre, so a long scrape does not rebuild the shell every frame.
        const next = body ? body.crush.map(depth => Math.round(depth * 100) / 100) : [];
        // A replay seek can straighten metal; then everything starts again from the whole car.
        if (jumped || next.length !== crush.length || next.some((depth, i) => depth < crush[i]!)) { forget(); jumped = true; }
        crushKey = key; crush = next; field = null; pending = crushed();
        if (jumped) { for (const bit of [...loose.keys()]) drop(bit); shown = ''; }
      }
      if (parts !== shown) {
        shown = parts;
        for (const mesh of panels()) mesh.geometry = sourceOf(mesh);
        model.setDamage?.(gone);
        for (const mesh of panels()) show(mesh);
        for (let bit = 0; bit < CAR_PARTS.length; bit++) {
          if (partDetached(mask, bit)) { if (!loose.has(bit)) hang(bit); } else drop(bit);
        }
      }
      if (pending) dent(now, jumped);
      group.userData.detached = gone || (dented ? OWN_GEOMETRY : 0);
      const air = Math.min(1.6, speed * speed / 1600), rough = Math.min(1, Math.abs(speed) / 25) * (reduced ? 0 : 1);
      for (const panel of loose.values()) {
        const { hinge } = panel;
        const shake = hinge.shake * rough * (Math.sin(now * 23 + panel.phase) + 0.6 * Math.sin(now * 37.3 + panel.phase * 2.3));
        const target = hinge.rest + hinge.air * air + shake;
        if (jumped || reduced) { panel.angle = hinge.rest + hinge.air * air; panel.rate = 0; }
        else {
          panel.rate += ((target - panel.angle) * 160 - panel.rate * 9) * dt; panel.angle += panel.rate * dt;
          if (Math.abs(panel.angle) > hinge.limit) { panel.angle = Math.sign(panel.angle) * hinge.limit; panel.rate *= -0.3; }
        }
        panel.mount.rotation[hinge.axis] = panel.angle;
      }
      // A wheel moves back with the metal it is bolted to, toes in or out, and leans.
      wheels.forEach((entry, i) => {
        if (!entry) return;
        const { wheel } = entry, bent = body?.bent[i] ?? 0, side = Math.sign(entry.x) || 1;
        const pushed = crush.length ? crush[i < 2 ? (side > 0 ? Face.Front : Face.Front + 2) : (side > 0 ? Face.Rear : Face.Rear + 2)]! : 0;
        wheel.position.z = entry.z + (i < 2 ? -1 : 1) * Math.max(0, pushed - 0.25) * 0.35;
        wheel.rotation.z = entry.lean + side * bent * 0.2;
        // animate() has just set the steering angle; the bend adds to it.
        if (bent > 0) wheel.rotation.y += (i % 2 ? 1 : -1) * bent * (i < 2 ? 0.14 : 0.07);
      });
      if (!shell || !rocking) return;
      if (jumped || reduced) { quiet(); }
      else for (const [angle, rate, spring, damping] of [['pitch', 'pitchRate', 110, 7], ['roll', 'rollRate', 95, 6.5], ['heave', 'heaveRate', 150, 9]] as const) {
        sway[rate] += (-spring * sway[angle] - damping * sway[rate]) * dt; sway[angle] += sway[rate] * dt;
      }
      shell.rotation.set(sway.pitch, 0, sway.roll); shell.position.y = rest.y + sway.heave;
      if (Math.abs(sway.pitch) + Math.abs(sway.roll) + Math.abs(sway.heave) + (Math.abs(sway.pitchRate) + Math.abs(sway.rollRate) + Math.abs(sway.heaveRate)) * 0.1 < 2e-4) {
        rocking = false; quiet(); shell.rotation.set(0, 0, 0); shell.position.y = rest.y;
      }
    },
    jolt(left, ahead) {
      if (!shell) return;
      rocking = true;
      // The road holds the tyres while the body keeps going: struck from behind it rears up, stopped it dives.
      const limit = (value: number, most: number) => Math.max(-most, Math.min(most, value));
      sway.pitchRate = limit(sway.pitchRate - ahead * 0.075, 1); sway.rollRate = limit(sway.rollRate + left * 0.095, 1);
      sway.heaveRate = limit(sway.heaveRate + Math.sqrt(left * left + ahead * ahead) * 0.03, 0.5);
    },
    take(bit) {
      const made = model.breakPart?.(bit);
      drop(bit);
      if (!made) return null;
      const dents = dentPanel(bit, made.object);
      panelDents.delete(bit); made.object.userData.release = () => free(dents);
      if (crushed() && dents.key !== crushKey) thrown.push({ dents, field: field ??= dentField(crush, measure()), key: crushKey });
      // Leave from where it hung, not from where it was fitted.
      left.get(bit)?.decompose(made.object.position, made.object.quaternion, made.object.scale);
      left.delete(bit);
      return made;
    },
    reset() {
      forget(); for (const bit of [...loose.keys()]) drop(bit);
      left.clear(); crushKey = ''; crush = []; shown = ''; rocking = false; lastTime = -Infinity; quiet();
      if (shell) { shell.rotation.set(0, 0, 0); shell.position.y = rest.y; }
      for (const entry of wheels) if (entry) { entry.wheel.position.z = entry.z; entry.wheel.rotation.z = entry.lean; }
    },
    dispose() { this.reset(); },
  };
}

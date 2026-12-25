import * as THREE from 'three';
import { fullscreenMaterial } from './fullscreen';

/**
 * Static against moving sun-shadow casters in the real picture (round 26, PIPELINE's cached caster path in pass.ts).
 *
 * ONE light (LIGHT's key light: no new shadow-casting light) casts both. Marked with `markStaticShadowLight`, its map is
 * made of two parts:
 *
 * - the static casters (`markStaticCaster`: scenery that never moves, on its own layers plus REAL_STATIC_CASTER_LAYER,
 *   `castShadow` true), drawn into a cached depth map only when the light's shadow frame changes (the light's or its
 *   target's world position, its shadow camera's box or map size: the owner snaps the light and its target to whole
 *   shadow texels, or coarser, so the frame changes in steps), when the static casters shown change (one added or
 *   removed, shown or hidden, an instanced mesh's count), or when its owner sets `light.shadow.needsUpdate = true` (the
 *   scenery changed in place);
 * - every frame the light's own map starts with a copy of that depth. Moving casters (cars, people) then use the
 *   regular hardware depth test. For incompatible maps the fullscreen merge after the moving pass does the same job.
 *
 * A material samples the one map as before: nothing changes in LIGHT's shaders. Between two snaps the frame is the same,
 * so the cache lines up with the map texel for texel. Other casting lights (not marked) draw everything every frame, as
 * before. Point lights (cube maps) are never cached.
 */
export const REAL_STATIC_CASTER_LAYER = 5;
const STATIC_BIT = 1 << REAL_STATIC_CASTER_LAYER;

/** A light that casts (three's Light type leaves `shadow` and `target` to its subclasses). */
type CastingLight = THREE.Light & { shadow?: THREE.LightShadow; target?: THREE.Object3D };

/** Marks scenery that never moves as a static caster (it keeps its own layers, so it still draws where it did). */
export function markStaticCaster(object: THREE.Object3D): void { object.layers.enable(REAL_STATIC_CASTER_LAYER); }

export function isStaticCaster(object: THREE.Object3D): boolean { return (object.layers.mask & STATIC_BIT) !== 0; }

/**
 * The static casters held back from a static light's own (moving) map: each one's cast saved in `saved` (by index) and
 * turned off while it is still marked static. Undo with restoreStaticCasters.
 */
export function holdBackStaticCasters(casters: readonly THREE.Object3D[], saved: boolean[]): void {
  for (let i = 0; i < casters.length; i++) {
    const caster = casters[i]!;
    saved[i] = caster.castShadow;
    if (isStaticCaster(caster)) caster.castShadow = false;
  }
}

/**
 * Puts back what holdBackStaticCasters saved, last first (review, third pass: a caster listed twice saved false the
 * second time; restored in the same order, it stopped casting for good).
 */
export function restoreStaticCasters(casters: readonly THREE.Object3D[], saved: readonly boolean[]): void {
  for (let i = casters.length - 1; i >= 0; i--) casters[i]!.castShadow = saved[i]!;
}

/** Marks a shadow-casting light (directional or spot) whose static casters are cached. Three's own renders never redraw it. */
export function markStaticShadowLight(light: THREE.Light): void {
  light.userData.realShadow = 'static';
  const shadow = (light as CastingLight).shadow;
  if (shadow) { shadow.autoUpdate = false; shadow.needsUpdate = true; }
}

export function isStaticShadowLight(light: THREE.Light): boolean {
  return light.userData.realShadow === 'static' && !(light as THREE.PointLight).isPointLight && !!(light as CastingLight).shadow;
}

/** The frame of a light's shadow map, for the static map's re-render test (exported for tests). */
export function shadowFrameKey(light: THREE.Light, out: number[] = []): number[] {
  const shadow = (light as CastingLight).shadow!, camera = shadow.camera as THREE.OrthographicCamera & THREE.PerspectiveCamera;
  const m = light.matrixWorld.elements, target = (light as CastingLight).target?.matrixWorld.elements;
  // Written by index (round 27, second pass): emptying with length = 0 dropped the array's store each call.
  out[0] = m[12]!; out[1] = m[13]!; out[2] = m[14]!;
  out[3] = target ? target[12]! : 0; out[4] = target ? target[13]! : 0; out[5] = target ? target[14]! : 0;
  out[6] = camera.left ?? 0; out[7] = camera.right ?? 0; out[8] = camera.top ?? 0; out[9] = camera.bottom ?? 0;
  out[10] = camera.near; out[11] = camera.far; out[12] = camera.fov ?? 0; out[13] = shadow.mapSize.x; out[14] = shadow.mapSize.y;
  out.length = 15;
  return out;
}

/** Whether an object and every parent up to the scene are shown (three's shadow walk stops at a hidden parent). */
function shown(object: THREE.Object3D, scene: THREE.Object3D): boolean {
  let at: THREE.Object3D | null = object;
  while (at && at !== scene) { if (!at.visible) return false; at = at.parent; }
  return at === scene && scene.visible;
}

/**
 * What the static map holds, as one number: the static casters shown and casting, an instanced batch by its count and
 * its instance matrices' version, every caster by its place (to 1/64 m). It changes when one is added, removed, shown,
 * hidden, turned to cast or not, moved, or an instanced batch is refilled, to another count or the same one (exported
 * for tests). Review 2 #7: the former sum of counts missed a refill to the same count and two changes that cancelled
 * (LIGHT: at Tokyo about 7 of 600 frames left the static map stale until the light's next step). A hash, not a sum;
 * `hash * 31` stays under 2^36 after the modulus, so every step is exact in doubles. It only stays still between the
 * key's steps because LIGHT's trees hold their shadow instances between them (07c96c66): a batch rewritten every frame
 * would redraw the map every frame.
 */
export function staticCasterSignature(casters: readonly THREE.Object3D[], scene: THREE.Object3D): number {
  let hash = casters.length * 7919;
  for (let i = 0; i < casters.length; i++) {
    const object = casters[i]!;
    if (!object.castShadow || !shown(object, scene)) continue;
    const instanced = (object as THREE.InstancedMesh).isInstancedMesh ? object as THREE.InstancedMesh : null;
    const count = instanced ? instanced.count : 0, version = instanced ? instanced.instanceMatrix.version : 0;
    const e = object.matrixWorld.elements;
    hash = (hash * 31 + (i + 1) * (count + 1) + version * 7 + Math.round(e[12]! * 64) * 11 + Math.round(e[13]! * 64) * 13
      + Math.round(e[14]! * 64) * 17) % 2147483647;
  }
  return hash;
}

const MODULUS = 2147483647;
/** The matrix elements a share hashes: the position to 1/64 m, the basis to 1/1024 (a moved, turned or scaled caster). */
const HASHED = [12, 13, 14, 0, 1, 2, 4, 5, 6, 8, 9, 10] as const;
/** One caster's or instance's share of a boxed signature, from its id and its frame. */
function placeHash(seed: number, e: ArrayLike<number>, offset: number): number {
  let h = seed % MODULUS;
  for (let i = 0; i < HASHED.length; i++) {
    const k = HASHED[i]!;
    h = (h * 31 + Math.round(e[offset + k]! * (k >= 12 ? 64 : 1024)) + 7) % MODULUS;
  }
  return (h + MODULUS) % MODULUS;
}

/** What a boxed signature keeps of a caster between judgements (sixth pass: its world spheres too). */
interface Kept {
  object: THREE.Object3D;
  /** The caster when it is an instanced batch. */
  batch: THREE.InstancedMesh | null;
  /** Its matrixWorld's elements (three keeps the one array for the matrix's life). */
  elements: ArrayLike<number>;
  /** Where it stood when placed: position, a fingerprint of its basis, a batch's matrices' version and count. */
  x: number; y: number; z: number; basis: number; version: number; count: number;
  /** A plain caster's world bounding sphere (radius under 0: an empty one, outside every box) and its share when inside the box. */
  cx: number; cy: number; cz: number; r: number; hash: number;
  /**
   * A plain caster with a sphere of its own (THREE.BatchedMesh): that sphere as placed, in the caster's frame. Its owner
   * may write it in place with the matrix unmoved (the parked cars' batches, round the cars shown), which is a move.
   */
  own: boolean; ox: number; oy: number; oz: number; or: number;
  /** A batch's instances: world centre x, y, z, radius and share, five numbers each (grown, never shrunk). */
  spheres: Float64Array | null;
  /** A batch's own world sphere as three culls it (its `boundingSphere`; radius -1 while it has none). */
  bx: number; by: number; bz: number; br: number;
  /** The light's frame (frameVersion) its share and nearness were judged for; -1 once placed again. */
  frame: number;
  share: number;
  /**
   * Within MARGIN of the box (a batch: an instance within it, or, if the moving map may draw it, its own sphere): read
   * every frame, and held back from the moving map if it may draw it.
   */
  near: boolean;
  /** Its frustumCulled when placed (one never culled that the moving map may draw is held back wherever it stands). */
  culled: boolean;
  /**
   * On a layer besides the static one when placed: the moving map may draw it (LIGHT's held tree copies, on the static
   * layer alone, are drawn only into the cached map).
   */
  drawn: boolean;
}

/** How far outside the light's box a caster is still read every frame (m). */
const MARGIN = 8;
/** Where a sphere lies against the light's box (BoxedSignature's `reach`). */
const OUTSIDE = 0, NEAR = 1, INSIDE = 2;
const basisOf = (e: ArrayLike<number>): number => e[0]! + e[1]! * 3 + e[2]! * 5 + e[4]! * 7 + e[5]! * 11 + e[6]! * 13 + e[8]! * 17
  + e[9]! * 19 + e[10]! * 23;

/** A boxed signature (createBoxedSignature): call it once a frame per static light. */
export interface BoxedSignature {
  (casters: readonly THREE.Object3D[], scene: THREE.Object3D, light: THREE.Light): number;
  /**
   * The casters to hold back from the light's own (moving) map: of those the moving map may draw (on a layer besides the
   * static one), those within MARGIN of its box at the last whole judgement (a batch: an instance, or its own bounding
   * sphere) and those three never culls. Three culls the rest there.
   */
  readonly held: readonly THREE.Object3D[];
  /** Whether the last call judged every caster (the light's frame moved, the list changed, or `settle`). */
  readonly settled: boolean;
  /** Judges every caster now and returns the signature: before the cached map is drawn. */
  settle(casters: readonly THREE.Object3D[], scene: THREE.Object3D, light: THREE.Light): number;
}

/**
 * Round 27 (FRAME second pass): the static map's signature counting only what can reach its light's shadow box (exported
 * for tests). `staticCasterSignature` changed whenever any static caster changed anywhere: world.ts recycles its rails,
 * posts and lamps every few metres (their instanced batches rewritten, the instances near the car the same), the city
 * shows and hides chunks far off, and each redrew the cached map (a third of a dawn drive's 169 redraws in 1500 frames,
 * each +0.9 ms of CPU). Here a caster whose world bounding sphere lies wholly outside the light's box (across it, or
 * before its near plane or past its far one: three's shadow draw culls it) adds nothing, and an instanced batch adds its
 * instances inside the box, each by its own frame and in any order, so a refill that shifts or replaces instances far off
 * leaves the signature as it was. Shares are summed (order-free): the census's list order may change as chunks stream.
 *
 * Sixth pass: it still read every static caster every frame (at dawn 1791 of them, about 300 within reach of the box:
 * a WeakMap entry, the matrix, the cast and the parents each, 0.38 ms a frame, with the hold-back of all of them in
 * pass.ts 0.05 ms more). Now every caster is judged (placed in the world and against the box) only when the light's frame
 * moves, the list changes (a census walk completed with other casters) or the cached map is about to be drawn
 * (`settle`); a frame between reads only the casters `held`: those within MARGIN of the box (a batch: an instance, or
 * its own bounding sphere, by which three culls it whole) and any never culled, kept in a list with their records (no
 * WeakMap). A caster outside that list is not in the cached map (it lay outside the box when the map was last drawn) and
 * is not held back: should it come into the box between judgements (Kyoto's parked cars are static casters moved to
 * new spots ahead; a batch refilled), three draws it into the moving map, so its shadow is there at once, and the next
 * judgement takes it in. A caster's world spheres and shares are kept until it moves (a batch's until its matrices or
 * count change); a moved frame places nothing again, it only tests the spheres against the new box. Nothing is
 * allocated a frame (a batch's sphere store grows with its count).
 *
 * Final sweep: a caster with a sphere of its own (THREE.BatchedMesh) is also moved when that sphere is written in place
 * (CARS' parked batches keep their matrix for life and bound the cars shown), its share carries the sphere (other cars
 * shown: the cached map is drawn again), an empty sphere is outside, and such casters are read every frame wherever they
 * stand (a few dozen: the flora's and the parked cars' batches). Before, a fresh page that judged a parked batch before
 * its cars were shown kept the empty sphere, never held it back, and drew it into the moving map every frame, which a
 * rebuilt world did not (the switch proof at Nara and arcade 0).
 */
export function createBoxedSignature(): BoxedSignature {
  const frameKey: number[] = [], lastKey: number[] = [];
  let frameVersion = 0;
  const view = new THREE.Matrix4(), look = new THREE.Matrix4(), eye = new THREE.Vector3(), target = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), instance = new THREE.Matrix4(), composed = new THREE.Matrix4();
  const box = { left: 0, right: 0, top: 0, bottom: 0, near: 0, far: 0 };
  const kept = new WeakMap<THREE.Object3D, Kept>();
  /** The list judged last (the census swaps its two lists when a walk completes), its length and its records by index. */
  let list: readonly THREE.Object3D[] | null = null, listLength = -1;
  const records: (Kept | null)[] = [], listed: THREE.Object3D[] = [];
  /** The records read every frame, and their objects (the held list), as of the last whole judgement. */
  const watched: Kept[] = [], held: THREE.Object3D[] = [];
  let settled = false;
  /** Where a sphere (world centre, radius) lies: INSIDE the light's box (reaching it), NEAR (within MARGIN) or OUTSIDE. */
  const reach = (x: number, y: number, z: number, radius: number): number => {
    const v = view.elements;
    const lx = v[0]! * x + v[4]! * y + v[8]! * z + v[12]!, ly = v[1]! * x + v[5]! * y + v[9]! * z + v[13]!;
    const d = -(v[2]! * x + v[6]! * y + v[10]! * z + v[14]!);
    // How far the sphere's nearest point lies outside the box (negative: it reaches in), the largest over the axes.
    const out = Math.max(box.left - lx, lx - box.right, box.bottom - ly, ly - box.top, box.near - d, d - box.far) - radius;
    return out <= 0 ? INSIDE : out <= MARGIN ? NEAR : OUTSIDE;
  };
  /** Whether a caster stands elsewhere than where it was placed (a batch also: refilled). */
  const moved = (k: Kept): boolean => {
    const e = k.elements, batch = k.batch;
    if (k.x !== e[12] || k.y !== e[13] || k.z !== e[14] || k.basis !== basisOf(e)
      || (batch !== null && (k.version !== batch.instanceMatrix.version || k.count !== batch.count))) return true;
    if (!k.own) return false;
    // Its own sphere written in place, or dropped to be measured again (four numbers read).
    const s = (k.object as THREE.BatchedMesh).boundingSphere;
    return s === null || s.radius !== k.or || s.center.x !== k.ox || s.center.y !== k.oy || s.center.z !== k.oz;
  };
  /** Places a caster: its world sphere and share (a batch's, each instance's). */
  const place = (k: Kept): void => {
    const object = k.object, e = k.elements, geometry = (object as THREE.Mesh).geometry as THREE.BufferGeometry;
    k.x = e[12]!; k.y = e[13]!; k.z = e[14]!; k.basis = basisOf(e); k.frame = -1; k.culled = object.frustumCulled;
    k.drawn = (object.layers.mask & ~STATIC_BIT) !== 0;
    const batch = k.batch;
    // A mesh with a sphere of its own (THREE.BatchedMesh: the period city's flora; its geometry's is a template's) is
    // placed by it, as three's culling places it (Frustum.intersectsObject).
    const own = batch === null ? (object as THREE.Mesh & { boundingSphere?: THREE.Sphere | null }) : null;
    if (own !== null && own.boundingSphere !== undefined && own.boundingSphere === null) (own as THREE.BatchedMesh).computeBoundingSphere();
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const s = own?.boundingSphere ?? geometry.boundingSphere!, c = s.center;
    if (batch === null) {
      k.cx = c.x * e[0]! + c.y * e[4]! + c.z * e[8]! + e[12]!; k.cy = c.x * e[1]! + c.y * e[5]! + c.z * e[9]! + e[13]!;
      k.cz = c.x * e[2]! + c.y * e[6]! + c.z * e[10]! + e[14]!;
      k.r = s.radius * Math.max(Math.hypot(e[0]!, e[1]!, e[2]!), Math.hypot(e[4]!, e[5]!, e[6]!), Math.hypot(e[8]!, e[9]!, e[10]!));
      k.hash = placeHash(object.id * 7 + 1, e, 0);
      k.own = own?.boundingSphere != null;
      if (k.own) {
        // What it draws changed with its sphere (other cars shown): its share changes too, so the cached map is drawn again.
        k.ox = c.x; k.oy = c.y; k.oz = c.z; k.or = s.radius;
        const h = (k.hash * 31 + Math.round(c.x * 64) * 3 + Math.round(c.y * 64) * 5 + Math.round(c.z * 64) * 7 + Math.round(s.radius * 64) * 11) % MODULUS;
        k.hash = (h + MODULUS) % MODULUS;
      }
      return;
    }
    const count = batch.count, a = batch.instanceMatrix.array as ArrayLike<number>;
    k.version = batch.instanceMatrix.version; k.count = count;
    if (k.spheres === null || k.spheres.length < count * 5) k.spheres = new Float64Array(Math.max(8, count + (count >> 1)) * 5);
    const out = k.spheres;
    for (let i = 0; i < count; i++) {
      instance.fromArray(a, i * 16); composed.multiplyMatrices(object.matrixWorld, instance);
      const m = composed.elements, o = i * 5;
      out[o] = c.x * m[0]! + c.y * m[4]! + c.z * m[8]! + m[12]!; out[o + 1] = c.x * m[1]! + c.y * m[5]! + c.z * m[9]! + m[13]!;
      out[o + 2] = c.x * m[2]! + c.y * m[6]! + c.z * m[10]! + m[14]!;
      out[o + 3] = s.radius * Math.max(Math.hypot(m[0]!, m[1]!, m[2]!), Math.hypot(m[4]!, m[5]!, m[6]!), Math.hypot(m[8]!, m[9]!, m[10]!));
      out[o + 4] = placeHash(object.id * 7 + 3, m, 0);
    }
    // The batch's own sphere, as three's culling sees it (computed by three on its first test; none yet: always near).
    const whole = batch.boundingSphere;
    if (whole === null) { k.br = -1; return; }
    const b = whole.center;
    k.bx = b.x * e[0]! + b.y * e[4]! + b.z * e[8]! + e[12]!; k.by = b.x * e[1]! + b.y * e[5]! + b.z * e[9]! + e[13]!;
    k.bz = b.x * e[2]! + b.y * e[6]! + b.z * e[10]! + e[14]!;
    k.br = whole.radius * Math.max(Math.hypot(e[0]!, e[1]!, e[2]!), Math.hypot(e[4]!, e[5]!, e[6]!), Math.hypot(e[8]!, e[9]!, e[10]!));
  };
  /** Judges a placed caster against the light's box: its share now, and whether it is near. */
  const judge = (k: Kept): void => {
    k.frame = frameVersion;
    if (k.batch === null) {
      // An empty sphere (a batch showing nothing: three culls it wherever its centre lies) is outside.
      const at = k.r < 0 ? OUTSIDE : reach(k.cx, k.cy, k.cz, k.r);
      k.share = at === INSIDE ? k.hash : 0; k.near = at !== OUTSIDE;
      return;
    }
    // A batch: its instances inside, and near when one is, or when three might draw it whole (its own sphere near).
    const s = k.spheres!;
    let share = 0, near = false;
    for (let i = 0, o = 0; i < k.count; i++, o += 5) {
      const at = reach(s[o]!, s[o + 1]!, s[o + 2]!, s[o + 3]!);
      if (at === INSIDE) share = (share + s[o + 4]!) % MODULUS;
      if (at !== OUTSIDE) near = true;
    }
    k.share = share; k.near = near || (k.drawn && (k.br < 0 || reach(k.bx, k.by, k.bz, k.br) !== OUTSIDE));
  };
  /** Whether the light's shadow frame moved since the last call (then the box is taken again). */
  const frameMoved = (light: THREE.Light): boolean => {
    shadowFrameKey(light, frameKey);
    let changed = frameKey.length !== lastKey.length;
    for (let i = 0; !changed && i < frameKey.length; i++) changed = frameKey[i] !== lastKey[i];
    if (!changed) return false;
    for (let i = 0; i < frameKey.length; i++) lastKey[i] = frameKey[i]!;
    lastKey.length = frameKey.length;
    frameVersion++;
    const camera = (light as CastingLight).shadow!.camera as THREE.OrthographicCamera;
    // The shadow camera as three places it (LightShadow.updateMatrices): at the light, looking at its target.
    eye.setFromMatrixPosition(light.matrixWorld);
    const aim = (light as CastingLight).target;
    if (aim) target.setFromMatrixPosition(aim.matrixWorld); else target.set(eye.x, eye.y - 1, eye.z);
    look.lookAt(eye, target, camera.up ?? up).setPosition(eye);
    view.copy(look).invert();
    box.left = camera.left ?? -1; box.right = camera.right ?? 1; box.top = camera.top ?? 1; box.bottom = camera.bottom ?? -1;
    box.near = camera.near; box.far = camera.far;
    return true;
  };
  /** Every caster judged; the held list made again. */
  const judgeAll = (casters: readonly THREE.Object3D[], scene: THREE.Object3D): number => {
    if (casters !== list || casters.length !== listLength) {
      list = casters; listLength = casters.length;
      for (let i = 0; i < listLength; i++) {
        const object = casters[i]!;
        listed[i] = object;
        if (!(object as THREE.Mesh).geometry) { records[i] = null; continue; }
        let k = kept.get(object);
        if (!k) {
          const batch = (object as THREE.InstancedMesh).isInstancedMesh ? object as THREE.InstancedMesh : null;
          k = { object, batch, elements: object.matrixWorld.elements, x: NaN, y: 0, z: 0, basis: 0, version: 0, count: 0, cx: 0, cy: 0, cz: 0,
            r: 0, hash: 0, own: false, ox: 0, oy: 0, oz: 0, or: 0, spheres: null, bx: 0, by: 0, bz: 0, br: -1, frame: -1, share: 0, near: false, culled: true,
            drawn: true };
          kept.set(object, k);
        }
        records[i] = k;
      }
      records.length = listLength; listed.length = listLength;
    }
    let hash = 0, n = 0, h = 0;
    for (let i = 0; i < listLength; i++) {
      const k = records[i];
      if (!k) continue;
      if (moved(k)) place(k);
      if (k.frame !== frameVersion) judge(k);
      // Read every frame: what is near, what is never culled, and what may change its own sphere where it stands (a page
      // standing still has no other judgement to find a parked car shown since the last one).
      if (k.near || k.own || (k.drawn && !k.culled)) {
        watched[n++] = k;
        if (k.drawn && (k.near || !k.culled)) held[h++] = k.object;
      }
      if (k.share !== 0 && k.object.castShadow && shown(k.object, scene)) hash = (hash + k.share) % MODULUS;
    }
    watched.length = n; held.length = h;
    settled = true;
    return hash;
  };
  /** Whether `casters` lists what the last list did, in its order (the census's next walk often finds the same). */
  const sameList = (casters: readonly THREE.Object3D[]): boolean => {
    if (casters.length !== listLength) return false;
    for (let i = 0; i < listLength; i++) if (casters[i] !== listed[i]) return false;
    return true;
  };
  const signature = (casters: readonly THREE.Object3D[], scene: THREE.Object3D, light: THREE.Light): number => {
    if (frameMoved(light) || ((casters !== list || casters.length !== listLength) && !sameList(casters))) return judgeAll(casters, scene);
    list = casters;
    settled = false;
    let hash = 0;
    for (let i = 0; i < watched.length; i++) {
      const k = watched[i]!, object = k.object;
      if (moved(k)) { place(k); judge(k); }
      if (k.share !== 0 && object.castShadow && shown(object, scene)) hash = (hash + k.share) % MODULUS;
    }
    return hash;
  };
  return Object.defineProperties(signature, {
    held: { get: () => held },
    settled: { get: () => settled },
    settle: { value: (casters: readonly THREE.Object3D[], scene: THREE.Object3D, light: THREE.Light): number => {
      frameMoved(light);
      return judgeAll(casters, scene);
    } },
  }) as BoxedSignature;
}

/**
 * The static lights' last drawn frames: `due(light, signature)` says whether its cached static map must be drawn now
 * (its frame or the casters' signature changed, its owner set `needsUpdate`, or it has none yet).
 */
export function staticShadowFrames() {
  const frames = new WeakMap<THREE.Light, number[]>(), key: number[] = [];
  return {
    due(light: THREE.Light, signature = 0, drawn = true): boolean {
      const shadow = (light as CastingLight).shadow!;
      shadow.autoUpdate = false;
      shadowFrameKey(light, key); key.push(signature);
      let last = frames.get(light);
      let moved = !last || last.length !== key.length;
      for (let i = 0; !moved && i < key.length; i++) moved = key[i] !== last![i];
      // Kept in its own array, written by index (sixth pass: a copy a moved frame).
      if (moved) {
        if (!last) frames.set(light, last = []);
        for (let i = 0; i < key.length; i++) last[i] = key[i]!;
        last.length = key.length;
      }
      return moved || shadow.needsUpdate || !drawn;
    },
  };
}

/** Writes the cached static depth into a light's map where it is nearer (the moving casters are already there). */
const MERGE_FRAGMENT = /* glsl */ `
uniform highp sampler2D cached;
void main() {
  float depth = texelFetch(cached, ivec2(gl_FragCoord.xy), 0).r;
  if (depth >= 1.0) discard;
  gl_FragDepth = depth;
}
`;

/**
 * The cached static maps (one depth target per static light, the size of its map) and the merge into the live map.
 * Run `drawStatic` inside the shadow map's render (it swaps the light's map for the cache), `merge` after it.
 */
export function createStaticShadowCache(renderer: THREE.WebGLRenderer) {
  const targets = new Map<THREE.Light, THREE.WebGLRenderTarget>();
  // r186 clears the target once, immediately before drawing the moving casters.
  // Seed it at that point so depth rejection works for occluded moving casters
  // and we don't have to switch back to the map and shade every texel later.
  let seeding: CastingLight | undefined, seeded: THREE.RenderTarget | undefined;
  let clear: THREE.WebGLRenderer['clear'];
  function seedDepth(colour = true, depth = true, stencil = true) {
    const live = renderer.getRenderTarget();
    const cache = seeding && targets.get(seeding);
    const from = cache?.depthTexture, to = live?.depthTexture;
    if (!depth || !live || live !== seeding?.shadow?.map || !cache || cache === live ||
        !from || !to || from.format !== to.format || from.type !== to.type ||
        cache.width !== live.width || cache.height !== live.height || live.samples || live.stencilBuffer) {
      clear.call(renderer, colour, depth, stencil);
      return;
    }
    // WebGLRenderer's depth copy uses a nearest framebuffer blit and unbinds
    // both targets. Restore the live map before Three sets the shadow viewport.
    try {
      renderer.copyTextureToTexture(from, to);
      seeded = live;
    } finally { renderer.setRenderTarget(live); }
    if (colour) clear.call(renderer, true, false, false);
  }
  const uniforms: Record<string, THREE.IUniform> = { cached: { value: null } };
  const merge = fullscreenMaterial('SORA real static shadow merge', MERGE_FRAGMENT, uniforms);
  Object.assign(merge, { depthTest: true, depthWrite: true, colorWrite: false, depthFunc: THREE.LessEqualDepth });
  const quad = new THREE.Mesh(new THREE.BufferGeometry(), merge);
  quad.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  quad.frustumCulled = false; quad.matrixAutoUpdate = false;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // A restored WebGL context gives the caches new, empty textures (round 26 review 2 #1: read as depth 0, merged, they
  // put the whole scene in the key's shadow until the light's frame moved): forgotten, each static light is due again.
  // Only dropped: their GL objects went with the lost context (deleting them on the new one is an invalid operation).
  const forget = () => targets.clear();
  const canvas = renderer.domElement as HTMLCanvasElement | undefined;
  canvas?.addEventListener?.('webglcontextrestored', forget);

  function target(light: THREE.Light): THREE.WebGLRenderTarget {
    const shadow = (light as CastingLight).shadow!, extents = shadow.getFrameExtents();
    const width = shadow.mapSize.x * extents.x, height = shadow.mapSize.y * extents.y;
    let cache = targets.get(light);
    if (cache && (cache.width !== width || cache.height !== height)) { cache.depthTexture?.dispose(); cache.dispose(); cache = undefined; }
    if (!cache) {
      // Only its depth is read: a one-byte colour attachment (a framebuffer needs one in WebGL 1 terms; three adds it).
      cache = new THREE.WebGLRenderTarget(width, height, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: true,
        stencilBuffer: false, generateMipmaps: false });
      const depth = new THREE.DepthTexture(width, height, THREE.UnsignedIntType);
      depth.format = THREE.DepthFormat; depth.compareFunction = null;
      depth.minFilter = THREE.NearestFilter; depth.magFilter = THREE.NearestFilter;
      depth.name = `${light.name || 'light'}.staticShadow`;
      cache.depthTexture = depth;
      targets.set(light, cache);
    }
    return cache;
  }

  return {
    /** Whether the light has a cached static map of its map's size. */
    has(light: THREE.Light): boolean {
      const shadow = (light as CastingLight).shadow!, cache = targets.get(light), extents = shadow.getFrameExtents();
      return !!cache && cache.width === shadow.mapSize.x * extents.x && cache.height === shadow.mapSize.y * extents.y;
    },
    /**
     * Inside the shadow map's render: draws the static lights' static casters (`draw` with a view on
     * REAL_STATIC_CASTER_LAYER alone) into their caches, the lights' own maps put back after.
     */
    drawStatic(lights: readonly THREE.Light[], draw: (lights: THREE.Light[]) => void): void {
      if (lights.length === 0) return;
      const live = lights.map(light => (light as CastingLight).shadow!.map);
      try {
        for (const light of lights) { const shadow = (light as CastingLight).shadow!; shadow.map = target(light); shadow.needsUpdate = true; }
        draw(lights as THREE.Light[]);
      } finally {
        lights.forEach((light, i) => { (light as CastingLight).shadow!.map = live[i] ?? null; });
      }
    },
    drawMoving(lights: readonly THREE.Light[], draw: () => void) {
      seeded = undefined;
      const light = lights[0] as CastingLight | undefined;
      if (lights.length !== 1 || !light?.shadow?.map || !targets.has(light) ||
          !renderer.copyTextureToTexture || renderer.shadowMap.type === THREE.VSMShadowMap) {
        draw();
        return;
      }
      seeding = light;
      clear = renderer.clear;
      renderer.clear = seedDepth;
      try { draw(); } finally { renderer.clear = clear; seeding = undefined; }
    },
    /** After the shadow maps, merge any map we couldn't seed at clear time. */
    merge(lights: readonly THREE.Light[]): void {
      const autoClear = renderer.autoClear, previous = renderer.getRenderTarget();
      renderer.autoClear = false;
      try {
        for (const light of lights) {
          const map = (light as CastingLight).shadow!.map, cache = targets.get(light);
          if (!map || map === seeded || !cache || cache.width !== map.width || cache.height !== map.height) continue;
          uniforms.cached!.value = cache.depthTexture;
          renderer.setRenderTarget(map as THREE.WebGLRenderTarget);
          renderer.render(quad, camera);
        }
      } finally { renderer.autoClear = autoClear; renderer.setRenderTarget(previous); }
    },
    dispose(): void {
      canvas?.removeEventListener?.('webglcontextrestored', forget);
      for (const cache of targets.values()) { cache.depthTexture?.dispose(); cache.dispose(); }
      targets.clear(); quad.geometry.dispose(); merge.dispose();
    },
  };
}

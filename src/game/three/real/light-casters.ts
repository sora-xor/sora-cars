import * as THREE from 'three';
import { periodCityAttachments } from '../period-city/attachments';
import { censusOf } from './scene-census';
import { markStaticCaster, markStaticShadowLight, REAL_STATIC_CASTER_LAYER, shadowFrameKey } from './shadows';
import { realOptions } from './options';

/**
 * LIGHT's side of the real picture's cached sun shadows (round 26). PIPELINE's cached caster path (real/shadows.ts,
 * pass.ts) draws ONE key light's map from two parts: its static casters, drawn into a cached depth map only when the
 * light's shadow frame changes, and every other caster, drawn every frame and merged with it. LIGHT decides what is
 * static and moves the light in steps:
 *
 * - the key light is marked static and its frame snapped coarsely (`snapKeyFrame`): the light and its target together
 *   to whole `step` metres along the light's own three axes (whole shadow texels across the map), its direction held
 *   until the sun turns by `turn`, and its shadow box widened by one step so the car's surroundings stay covered
 *   between steps: the cached map is drawn again a few times a second at speed, not every frame;
 * - scenery that never moves is marked static (`casterKind`), only what the main camera draws: never a car, a person,
 *   a flag or a banner, and never a plant NATURE sways in its vertex shader (crowns, bark, flora, understory), whose
 *   cached shadow would stand still under a swaying crown, unless `stillPlants` is set (then their shadows stay still);
 * - the period city streams its chunks in after the race starts: the marks are made again whenever CITY's attachment
 *   count (`periodCityAttachments`, period-city/attachments.ts), the scene's own children or the cars change, and the
 *   light's `shadow.needsUpdate` is set so the cache redraws. Until PIPELINE's pass finds a new mark (its rescan) the
 *   chunk is drawn with the moving casters every frame, so its shadow arrives with it;
 * - the trees' shadow batches (tree-batch.ts) are refilled from the camera every frame, each tree at the level of detail
 *   its distance from the camera picks: cached as they are, every tree crossing a level changed the static set's counts
 *   and redrew the cache (review 2 #3: half the frames on Irohazaka at 100 km/h). They are held instead (`holdTrees`): a
 *   static copy of each, refilled from it only when the light's frame steps or the marks are made again (`hold`, after
 *   the batches are filled for the frame), the batch itself casting nothing meanwhile. Between steps the cached trees
 *   keep the levels of the last step (a tenth of a second at speed).
 *
 * `step` 0 takes every mark back: world.ts's texel snap places the light and three draws it whole every frame.
 */
const STATIC_BIT = 1 << REAL_STATIC_CASTER_LAYER;
/** PIPELINE's live switches (pass.ts registers them; registering none here just reads the same object). */
const pipeline: { readonly shadowCasters?: number } = realOptions('pipeline', {});

/** NATURE's plants that sway in their vertex shaders (wind): crowns, bark, the city's flora, the forest understory. */
const PLANT = /crown|bark|leaves|leaf|flora|understory|fern|grass|reed|susuki|bamboo|hedge|shrub/i;
/** Things that move or animate whatever the wind: people, flags, banners, cloth, sprites, the sky's airship, traffic. */
const MOVING = /people|person|pedestrian|crowd|walker|flag|banner|nobori|streamer|cloth|curtain|sprite|airship|balloon|searchlight|train|tram|boat|ship|vehicle|traffic/i;

export type CasterKind = 'car' | 'moving' | 'plant' | 'static';

/** TreeBatch's group (tree-batch.ts), whose shadow batches it refills from the camera every frame. */
const CAMERA_FILLED = /^Instanced authored trees$/;

/** Whether a caster is an instanced batch its owner refills from the camera every frame (the trees' levels of detail). */
export function cameraFilled(object: THREE.Object3D): object is THREE.InstancedMesh {
  if (!(object as THREE.InstancedMesh).isInstancedMesh) return false;
  for (let at = object.parent; at; at = at.parent) if (CAMERA_FILLED.test(at.name)) return true;
  return false;
}

/** Whether `object` hangs in `scene`. */
function inScene(object: THREE.Object3D, scene: THREE.Object3D): boolean {
  for (let at: THREE.Object3D | null = object; at; at = at.parent) if (at === scene) return true;
  return false;
}

/** Whether an object and every parent are shown. */
function shown(object: THREE.Object3D): boolean {
  for (let at: THREE.Object3D | null = object; at; at = at.parent) if (!at.visible) return false;
  return true;
}

/**
 * What a caster is to the cache: under a car's group (`cars`), something that moves (`userData.realMoving`, or its
 * name, its material's or an ancestor's says a person, a flag, a banner...), a plant the wind sways, or static scenery.
 */
export function casterKind(object: THREE.Object3D, cars: ReadonlySet<THREE.Object3D>): CasterKind {
  let plant = false;
  for (let at: THREE.Object3D | null = object; at; at = at.parent) {
    if (cars.has(at)) return 'car';
    if (at.userData.realMoving) return 'moving';
    if (MOVING.test(at.name)) return 'moving';
    if (PLANT.test(at.name)) plant = true;
  }
  const materials = (object as THREE.Mesh).material;
  for (const material of Array.isArray(materials) ? materials : materials ? [materials] : []) {
    if (MOVING.test(material.name)) return 'moving';
    if (PLANT.test(material.name)) plant = true;
  }
  return plant ? 'plant' : 'static';
}

const axisX = new THREE.Vector3(), axisY = new THREE.Vector3(), axisZ = new THREE.Vector3(), toward = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Move the three axes of an orthographic shadow volume together. On a
 * diagonal road three independent snap thresholds can redraw the same
 * static town on three successive frames. Recenter within the existing
 * guard band, aligned to the original texel grid in the light plane. */
export class ShadowAnchor {
  private readonly last = new THREE.Vector3();
  private readonly centre = new THREE.Vector3();
  private step = 0;
  private tx = 0;
  private ty = 0;

  place(x: number, y: number, z: number, step: number, tx: number, ty: number, turned: boolean) {
    const c = this.centre, p = this.last, half = step * .5;
    const dx = x-p.x, dy = y-p.y, dz = z-p.z;
    const travel = Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dz));
    // On entry, a cut, a change of sun direction or a new projection
    // there is no useful direction of movement yet.
    if (turned || this.step!==step || this.tx!==tx || this.ty!==ty || travel>step) {
      this.step = step; this.tx = tx; this.ty = ty;
      c.set(Math.round(x/tx)*tx, Math.round(y/ty)*ty, Math.round(z/step)*step);
    } else if (Math.max(Math.abs(x-c.x),Math.abs(y-c.y),Math.abs(z-c.z))>half) {
      const lead = Math.max(0,half-Math.max(tx,ty)) / Math.max(travel,1e-6);
      c.set(Math.round((x+dx*lead)/tx)*tx, Math.round((y+dy*lead)/ty)*ty,
        Math.round((z+dz*lead)*1024)/1024);
    }
    p.set(x,y,z);
    return c;
  }
}


/**
 * Snaps the key light's frame coarsely in place (after world.ts placed it this frame): `held` is the direction (toward
 * the light) kept until world.ts's turns by more than `turn` radians from it (then it is taken and true is returned);
 * the target goes to whole `step` metres along the held direction's three axes (rounded to whole shadow texels across
 * the map), the light the same distance from it (to a sixteenth of a metre) along `held`. Returns whether the direction
 * was taken anew.
 */
export function snapKeyFrame(light: THREE.DirectionalLight, held: THREE.Vector3, step: number, turn: number, anchor?: ShadowAnchor): boolean {
  const target = light.target.position;
  toward.subVectors(light.position, target);
  const length = toward.length();
  if (!(length > 1e-6) || !(step > 0)) return false;
  toward.divideScalar(length);
  // The light's distance in whole sixteenths of a metre: world.ts turns its key a little every frame in Tokyo's late
  // chapters, and the direction's length, a few units in the last place, moved the light (and redrew the cache) every
  // frame with the target still (review 2 #3: Tokyo 1:0.9 stepped 21 times a second, 7 of them the target's own).
  const distance = Math.max(Math.round(length * 16) / 16, 1 / 16);
  let turned = false;
  if (!(held.lengthSq() > .5) || held.angleTo(toward) > turn) { held.copy(toward); turned = true; }
  axisZ.copy(held);
  axisX.crossVectors(UP, axisZ);
  if (!(axisX.lengthSq() > 1e-12)) axisX.set(1, 0, 0);
  axisX.normalize();
  axisY.crossVectors(axisZ, axisX);
  const camera = light.shadow.camera, map = light.shadow.mapSize;
  const texelX = (camera.right - camera.left) / Math.max(1, map.x), texelY = (camera.top - camera.bottom) / Math.max(1, map.y);
  const along = (texel: number) => texel > 0 ? Math.max(1, Math.round(step / texel)) * texel : step;
  const stepX = along(texelX), stepY = along(texelY);
  const x = target.dot(axisX), y = target.dot(axisY), z = target.dot(axisZ);
  const centre = texelX > 0 && texelY > 0 && step >= Math.max(texelX,texelY)
    ? anchor?.place(x,y,z,step,texelX,texelY,turned) : undefined;
  target.copy(axisX).multiplyScalar(centre?.x ?? Math.round(x / stepX) * stepX)
    .addScaledVector(axisY, centre?.y ?? Math.round(y / stepY) * stepY)
    .addScaledVector(axisZ, centre?.z ?? Math.round(z / step) * step);
  light.position.copy(target).addScaledVector(held, distance);
  light.updateMatrixWorld(); light.target.updateMatrixWorld();
  return turned;
}

/** The marks LIGHT keeps for one world: the key light's and its static casters', made again when the scene changes. */
export class StaticShadowCasters {
  /** The held direction toward the key (see snapKeyFrame). */
  readonly heldDirection = new THREE.Vector3();
  private readonly anchor = new ShadowAnchor();
  private marked: THREE.Object3D[] = [];
  private light: THREE.Light | null = null;
  /** world.ts's shadow box (left, right, top, bottom) before it was widened. */
  private box: [number, number, number, number] | null = null;
  private widened = 0;
  private attachments = -1;
  private children = -1;
  private carCount = -1;
  private stillPlants = -1;
  private holdTrees = -1;
  /** Round 27 (FRAME): the census's walks begun when a change was seen (-1: none waiting); see update. */
  private waitingFor = -1;
  /** Round 27 (LIGHT pass 4): a change seen while waiting: waited for again once the marks are made. */
  private again = false;
  /** The camera-filled batches held (see the header): each batch and its static copy. */
  private readonly held = new Map<THREE.InstancedMesh, THREE.InstancedMesh>();
  /** The held copies' parent, in the scene while any is held (on the static layer alone: only the static view draws them). */
  readonly heldGroup = new THREE.Group();
  /** The light's frame the held copies were last filled for. */
  private heldKey: number[] = [];
  private readonly frameKey: number[] = [];
  private refill = false;
  /** How many times the marks were made (tests, diagnostics). */
  passes = 0;
  /** How many times the held copies were refilled (tests, diagnostics). */
  refills = 0;

  /**
   * Once a frame, after world.ts placed the key light: marks the light, re-marks the static casters when the city
   * streamed a chunk in or out, the scene's children or the cars changed, and snaps the light's frame. `step` 0 takes
   * every mark back and leaves the light as world.ts placed it.
   */
  update(scene: THREE.Scene, light: THREE.DirectionalLight, cars: readonly { readonly group: THREE.Object3D }[], step: number,
    turn: number, stillPlants: boolean, cameraLayers: number, holdTrees = true): void {
    if (!(step > 0)) { this.release(); return; }
    if (this.light !== light) {
      this.release();
      markStaticShadowLight(light); this.light = light;
      const camera = light.shadow.camera;
      this.box = [camera.left, camera.right, camera.top, camera.bottom];
    }
    // The box widened by one step (half on each side): the snapped target lies within half a step of world.ts's.
    if (step !== this.widened) {
      const camera = light.shadow.camera, [left, right, top, bottom] = this.box!, half = step / 2;
      Object.assign(camera, { left: left - half, right: right + half, top: top + half, bottom: bottom - half });
      camera.updateProjectionMatrix();
      this.widened = step;
    }
    const plants = stillPlants ? 1 : 0, trees = holdTrees ? 1 : 0;
    // Round 27 (FRAME): with the real pass's scene census (scene-census.ts) the marks are made from its caster meshes
    // once a walk begun after the change completes (a second or two later; until then the new chunk casts with the
    // moving casters, as before its marks), not from a walk of the whole scene in the frame the chunk streamed in.
    // Third pass: a reset (world.ts: a course start or seek; the census's `wholeWanted`) marks at once from a walk of
    // the whole scene, as without a census, and ends any wait: a fresh page's world and a rebuilt one agree after it.
    const census = censusOf(scene), walkWhole = census === null || census.wholeWanted;
    const changed = periodCityAttachments.value !== this.attachments || scene.children.length !== this.children
      || cars.length !== this.carCount || plants !== this.stillPlants || trees !== this.holdTrees;
    if (changed && !walkWhole) {
      // A change while waiting leaves the wait as it is (round 27 pass 4: restarting it put the marks off for as long as
      // chunks streamed in faster than a walk, about every 80 m chunk at 100 km/h); it is waited for after the marks.
      if (this.waitingFor >= 0) this.again = true;
      else this.waitingFor = census!.begun;
      this.attachments = periodCityAttachments.value; this.children = scene.children.length; this.carCount = cars.length;
      this.stillPlants = plants; this.holdTrees = trees;
    }
    // (The census's `walks` is the begun-number of the last walk completed: a walk begun after the change has completed
    // once `walks` passes the begun-count read at it.)
    const counted = !walkWhole && this.waitingFor >= 0 && census!.walks > this.waitingFor;
    if (((changed || this.waitingFor >= 0) && walkWhole) || counted) {
      this.waitingFor = counted && this.again ? census!.begun : -1;
      this.again = false;
      this.stillPlants = plants; this.holdTrees = trees;
      this.mark(scene, cars, stillPlants, cameraLayers, holdTrees, counted && census ? census : null);
      if (this.held.size > 0 && this.heldGroup.parent !== scene) scene.add(this.heldGroup);
      if (this.held.size === 0) this.heldGroup.removeFromParent();
      this.attachments = periodCityAttachments.value; this.children = scene.children.length; this.carCount = cars.length;
      // The cache redraws with the new set this frame.
      light.shadow.needsUpdate = true;
      this.refill = true;
    }
    // PIPELINE's whole walk (its A/B, `shadowCasters` 0) draws what the camera's layers show: there the batches cast for
    // themselves (their copies are on the static layer alone).
    const whole = !((pipeline.shadowCasters ?? 1) > 0);
    for (const batch of this.held.keys()) batch.castShadow = whole;
    snapKeyFrame(light, this.heldDirection, step, turn, this.anchor);
    // A new frame: the held copies take the batches' trees (culled for it) once they are filled.
    shadowFrameKey(light, this.frameKey);
    if (this.frameKey.length !== this.heldKey.length || this.frameKey.some((value, i) => value !== this.heldKey[i])) {
      this.heldKey = this.frameKey.slice(); this.refill = true;
    }
  }

  /**
   * After the trees' batches are filled for the frame (world.ts: TreeBatch.update, before the shadow pass): the held
   * copies take their trees when the light's frame stepped or the marks were made again, and nothing otherwise.
   */
  hold(): void {
    if (!this.refill) return;
    this.refill = false;
    if (this.held.size === 0) return;
    this.refills++;
    for (const [batch, copy] of this.held) {
      const floats = batch.count * 16, matrices = copy.instanceMatrix;
      copy.count = batch.count;
      if (floats > 0) {
        (matrices.array as Float32Array).set((batch.instanceMatrix.array as Float32Array).subarray(0, floats));
        matrices.clearUpdateRanges(); matrices.addUpdateRange(0, floats); matrices.needsUpdate = true;
      }
      copy.matrixWorld.copy(batch.matrixWorld);
      copy.visible = batch.count > 0 && !!batch.parent && shown(batch.parent);
    }
  }

  private mark(scene: THREE.Scene, cars: readonly { readonly group: THREE.Object3D }[], stillPlants: boolean, cameraLayers: number,
    holdTrees: boolean, census: { readonly casterMeshes: readonly THREE.Object3D[] } | null = null): void {
    const carSet = new Set<THREE.Object3D>();
    for (const car of cars) carSet.add(car.group);
    const next: THREE.Object3D[] = [], hold: THREE.InstancedMesh[] = [];
    const visit = (object: THREE.Object3D) => {
      if (object.parent === this.heldGroup) return;
      // Only what casts (a held batch casts through its copy) and what the main camera draws (a mesh kept off every layer,
      // a hidden source, must not start casting through the static view's layer).
      const held = this.held.has(object as THREE.InstancedMesh);
      if (!(object.castShadow || held) || !((object as THREE.Mesh).isMesh) || (object.layers.mask & cameraLayers & ~STATIC_BIT) === 0) return;
      const kind = casterKind(object, carSet);
      if (!(kind === 'static' || (kind === 'plant' && stillPlants))) return;
      if (holdTrees && cameraFilled(object)) hold.push(object); else next.push(object);
    };
    // The census's meshes still in the scene (one detached since its walk is not), in the order of the walk below.
    if (census) { for (const object of census.casterMeshes) if (inScene(object, scene)) visit(object); } else scene.traverse(visit);
    const keep = new Set(next);
    for (const object of this.marked) if (!keep.has(object)) object.layers.disable(REAL_STATIC_CASTER_LAYER);
    for (const object of next) markStaticCaster(object);
    this.marked = next;
    const holding = new Set(hold);
    for (const batch of [...this.held.keys()]) if (!holding.has(batch)) this.letGo(batch);
    for (const batch of hold) if (!this.held.has(batch)) {
      const copy = new THREE.InstancedMesh(batch.geometry, batch.material, batch.instanceMatrix.count);
      copy.name = `Held ${batch.name}`;
      copy.count = 0; copy.visible = false; copy.frustumCulled = false; copy.matrixAutoUpdate = copy.matrixWorldAutoUpdate = false;
      copy.castShadow = true; copy.receiveShadow = false;
      copy.customDepthMaterial = batch.customDepthMaterial; copy.customDistanceMaterial = batch.customDistanceMaterial;
      copy.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      copy.layers.set(REAL_STATIC_CASTER_LAYER);
      batch.castShadow = false;
      this.held.set(batch, copy); this.heldGroup.add(copy);
    }
    this.passes++;
  }

  /** A held batch casts for itself again; its copy goes. */
  private letGo(batch: THREE.InstancedMesh): void {
    const copy = this.held.get(batch);
    if (!copy) return;
    batch.castShadow = true;
    this.heldGroup.remove(copy); copy.dispose();
    this.held.delete(batch);
  }

  /** The static casters marked now (tests, diagnostics). */
  get casters(): readonly THREE.Object3D[] { return this.marked; }
  /** The held batches' static copies (tests, diagnostics). */
  get heldCopies(): readonly THREE.InstancedMesh[] { return [...this.held.values()]; }

  /**
   * Takes every mark back (the rig released or the switch off): the casters leave the static layer, the light is an
   * ordinary caster again (shadows.ts's mark undone: three redraws it every frame) and its box is world.ts's again.
   */
  release(): void {
    for (const object of this.marked) object.layers.disable(REAL_STATIC_CASTER_LAYER);
    for (const batch of [...this.held.keys()]) this.letGo(batch);
    this.heldGroup.removeFromParent(); this.heldKey = []; this.refill = false;
    const light = this.light as THREE.DirectionalLight | null;
    if (light) {
      delete light.userData.realShadow;
      light.shadow.autoUpdate = true; light.shadow.needsUpdate = true;
      if (this.box) {
        const [left, right, top, bottom] = this.box;
        Object.assign(light.shadow.camera, { left, right, top, bottom });
        light.shadow.camera.updateProjectionMatrix();
      }
    }
    this.marked = []; this.light = null; this.box = null; this.widened = 0;
    this.attachments = this.children = this.carCount = this.stillPlants = this.holdTrees = -1;
    this.waitingFor = -1; this.again = false;
    this.heldDirection.set(0, 0, 0);
  }
}

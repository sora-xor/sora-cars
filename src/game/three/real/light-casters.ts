import * as THREE from 'three';
import { periodCityAttachments } from '../period-city/attachments';
import { markStaticCaster, markStaticShadowLight, REAL_STATIC_CASTER_LAYER } from './shadows';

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
 *   chunk is drawn with the moving casters every frame, so its shadow arrives with it.
 *
 * `step` 0 takes every mark back: world.ts's texel snap places the light and three draws it whole every frame.
 */
const STATIC_BIT = 1 << REAL_STATIC_CASTER_LAYER;

/** NATURE's plants that sway in their vertex shaders (wind): crowns, bark, the city's flora, the forest understory. */
const PLANT = /crown|bark|leaves|leaf|flora|understory|fern|grass|reed|susuki|bamboo|hedge|shrub/i;
/** Things that move or animate whatever the wind: people, flags, banners, cloth, sprites, the sky's airship, traffic. */
const MOVING = /people|person|pedestrian|crowd|walker|flag|banner|nobori|streamer|cloth|curtain|sprite|airship|balloon|searchlight|train|tram|boat|ship|vehicle|traffic/i;

export type CasterKind = 'car' | 'moving' | 'plant' | 'static';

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

/**
 * Snaps the key light's frame coarsely in place (after world.ts placed it this frame): `held` is the direction (toward
 * the light) kept until world.ts's turns by more than `turn` radians from it (then it is taken and true is returned);
 * the target goes to whole `step` metres along the held direction's three axes (rounded to whole shadow texels across
 * the map), the light the same distance from it along `held`. Returns whether the direction was taken anew.
 */
export function snapKeyFrame(light: THREE.DirectionalLight, held: THREE.Vector3, step: number, turn: number): boolean {
  const target = light.target.position;
  toward.subVectors(light.position, target);
  const distance = toward.length();
  if (!(distance > 1e-6) || !(step > 0)) return false;
  toward.divideScalar(distance);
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
  target.copy(axisX).multiplyScalar(Math.round(x / stepX) * stepX)
    .addScaledVector(axisY, Math.round(y / stepY) * stepY).addScaledVector(axisZ, Math.round(z / step) * step);
  light.position.copy(target).addScaledVector(held, distance);
  light.updateMatrixWorld(); light.target.updateMatrixWorld();
  return turned;
}

/** The marks LIGHT keeps for one world: the key light's and its static casters', made again when the scene changes. */
export class StaticShadowCasters {
  /** The held direction toward the key (see snapKeyFrame). */
  readonly held = new THREE.Vector3();
  private marked: THREE.Object3D[] = [];
  private light: THREE.Light | null = null;
  /** world.ts's shadow box (left, right, top, bottom) before it was widened. */
  private box: [number, number, number, number] | null = null;
  private widened = 0;
  private attachments = -1;
  private children = -1;
  private carCount = -1;
  private stillPlants = -1;
  /** How many times the marks were made (tests, diagnostics). */
  passes = 0;

  /**
   * Once a frame, after world.ts placed the key light: marks the light, re-marks the static casters when the city
   * streamed a chunk in or out, the scene's children or the cars changed, and snaps the light's frame. `step` 0 takes
   * every mark back and leaves the light as world.ts placed it.
   */
  update(scene: THREE.Scene, light: THREE.DirectionalLight, cars: readonly { readonly group: THREE.Object3D }[], step: number,
    turn: number, stillPlants: boolean, cameraLayers: number): void {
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
    const plants = stillPlants ? 1 : 0;
    if (periodCityAttachments.value !== this.attachments || scene.children.length !== this.children || cars.length !== this.carCount
      || plants !== this.stillPlants) {
      this.attachments = periodCityAttachments.value; this.children = scene.children.length; this.carCount = cars.length;
      this.stillPlants = plants;
      this.mark(scene, cars, stillPlants, cameraLayers);
      // The cache redraws with the new set this frame.
      light.shadow.needsUpdate = true;
    }
    snapKeyFrame(light, this.held, step, turn);
  }

  private mark(scene: THREE.Scene, cars: readonly { readonly group: THREE.Object3D }[], stillPlants: boolean, cameraLayers: number): void {
    const carSet = new Set<THREE.Object3D>();
    for (const car of cars) carSet.add(car.group);
    const next: THREE.Object3D[] = [];
    scene.traverse(object => {
      // Only what casts and what the main camera draws (a mesh kept off every layer, a hidden source, must not start
      // casting through the static view's layer).
      if (!object.castShadow || !((object as THREE.Mesh).isMesh) || (object.layers.mask & cameraLayers & ~STATIC_BIT) === 0) return;
      const kind = casterKind(object, carSet);
      if (kind === 'static' || (kind === 'plant' && stillPlants)) next.push(object);
    });
    const keep = new Set(next);
    for (const object of this.marked) if (!keep.has(object)) object.layers.disable(REAL_STATIC_CASTER_LAYER);
    for (const object of next) markStaticCaster(object);
    this.marked = next;
    this.passes++;
  }

  /** The static casters marked now (tests, diagnostics). */
  get casters(): readonly THREE.Object3D[] { return this.marked; }

  /**
   * Takes every mark back (the rig released or the switch off): the casters leave the static layer, the light is an
   * ordinary caster again (shadows.ts's mark undone: three redraws it every frame) and its box is world.ts's again.
   */
  release(): void {
    for (const object of this.marked) object.layers.disable(REAL_STATIC_CASTER_LAYER);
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
    this.attachments = this.children = this.carCount = this.stillPlants = -1;
    this.held.set(0, 0, 0);
  }
}

import * as THREE from 'three';
import { isStaticCaster } from './shadows';

/** The census each real pass keeps of its scene, for the other walkers of that scene (round 27, second pass). */
const censuses = new WeakMap<THREE.Object3D, SceneCensus>();
/**
 * The live census of `scene` (its real pass walks it a share a frame), or null when no real pass walks it. The car
 * layer's scene plan (car-layer.ts hidePlan) and LIGHT's static caster marks (light-casters.ts) read its lists instead
 * of walking the whole scene themselves (2-3.4 ms each, 11 times each in a 1500-frame night drive).
 */
export function censusOf(scene: THREE.Object3D): SceneCensus | null { return censuses.get(scene) ?? null; }

/**
 * The real pass's census of its scene (round 27, review 2 #11): the shadow-casting lights, the static shadow casters
 * (meshes, lines and points on the static caster layer, real/shadows.ts) and the late layer's outermost objects.
 *
 * Until round 26 the pass walked the whole scene for the casters every 120 frames and again for the late layer every
 * 120 frames (2-3 ms of CPU each on the M1 Ultra at Tokyo's night stretch, two in one frame at times: a CPU spike). The
 * census walks it a share at a time instead (`step`, once a frame: about a 90th of the last walk's objects, at least
 * 512), into lists of its own that replace the published ones when a walk completes, so an object added later is found
 * within about a second and a half and no frame walks more than its share. A new scene, a preparation or a light newly
 * marked static walks the whole scene at once (`full`). It allocates nothing once its arrays have grown.
 *
 * Round 27 (second pass): it also keeps every light, the car layer's inhabitants and the shadow-casting meshes, for the
 * other walkers of the scene (`censusOf`); `begun` counts the walks begun, so a reader that saw a change can wait for a
 * walk begun after it (`walks > begunThen`).
 */
export class SceneCensus {
  /** The last complete walk's shadow-casting lights (castShadow then: the pass checks it again every frame). */
  lights: THREE.Light[] = [];
  /** The last complete walk's static casters, in tree order. */
  staticCasters: THREE.Object3D[] = [];
  /** The last complete walk's outermost objects on the late layer (the scene itself if it is on it). */
  lateRoots: THREE.Object3D[] = [];
  /** The last complete walk's lights, casting or not, in tree order (the car layer's own scene). */
  allLights: THREE.Light[] = [];
  /** The last complete walk's objects tagged `userData.pixelInhabitant` (the car layer's people), in tree order. */
  inhabitants: THREE.Object3D[] = [];
  /** The last complete walk's meshes that cast a shadow or are instanced (LIGHT's static caster marks), in tree order. */
  casterMeshes: THREE.Object3D[] = [];
  /** Completed walks. */
  walks = 0;
  /** Walks begun (a walk begun after a change sees it: wait until `walks` passes the count read at the change). */
  begun = 0;
  private nextLights: THREE.Light[] = [];
  private nextAllLights: THREE.Light[] = [];
  private nextInhabitants: THREE.Object3D[] = [];
  private nextCasterMeshes: THREE.Object3D[] = [];
  private nextCasters: THREE.Object3D[] = [];
  private nextLate: THREE.Object3D[] = [];
  private readonly stack: THREE.Object3D[] = [];
  private readonly within: boolean[] = [];
  private scene: THREE.Object3D | null = null;
  private visited = 0;
  private lastCount = 0;

  constructor(private readonly lateBit: number, private readonly framesPerWalk = 90, private readonly minimumStep = 512) {}

  /** Stops publishing this census for its scene (the pass is disposed). */
  release(): void { if (this.scene && censuses.get(this.scene) === this) censuses.delete(this.scene); }

  /** Walks the whole scene now. */
  full(scene: THREE.Object3D): void { this.begin(scene); this.advance(Infinity); }

  /** One frame's share of the walk (a new scene is walked whole at once). True when a walk completed in this call. */
  step(scene: THREE.Object3D): boolean {
    if (scene !== this.scene) { this.full(scene); return true; }
    if (this.stack.length === 0) this.begin(scene);
    return this.advance(Math.max(this.minimumStep, Math.ceil(this.lastCount / this.framesPerWalk)));
  }

  /** The objects one `step` visits at most (tests). */
  get stepSize(): number { return Math.max(this.minimumStep, Math.ceil(this.lastCount / this.framesPerWalk)); }

  private begin(scene: THREE.Object3D): void {
    if (this.scene !== scene) { this.release(); censuses.set(scene, this); }
    this.scene = scene;
    this.begun++;
    this.stack.length = 0; this.within.length = 0;
    this.nextLights.length = 0; this.nextCasters.length = 0; this.nextLate.length = 0;
    this.nextAllLights.length = 0; this.nextInhabitants.length = 0; this.nextCasterMeshes.length = 0;
    this.visited = 0;
    this.stack.push(scene); this.within.push(false);
  }

  private advance(budget: number): boolean {
    const stack = this.stack, within = this.within;
    let n = 0;
    while (stack.length > 0 && n < budget) {
      const object = stack.pop()!, inLate = within.pop()!;
      n++;
      const late = (object.layers.mask & this.lateBit) !== 0;
      if (late && !inLate) this.nextLate.push(object);
      if ((object as THREE.Light).isLight) {
        this.nextAllLights.push(object as THREE.Light);
        if (object.castShadow) this.nextLights.push(object as THREE.Light);
      } else {
        const mesh = (object as THREE.Mesh).isMesh;
        if (isStaticCaster(object) && (mesh || (object as THREE.Line).isLine || (object as THREE.Points).isPoints)) this.nextCasters.push(object);
        if (mesh && (object.castShadow || (object as THREE.InstancedMesh).isInstancedMesh)) this.nextCasterMeshes.push(object);
        if (object.userData.pixelInhabitant === true) this.nextInhabitants.push(object);
      }
      // Children in reverse, so they pop in order: the order of three's traverse (depth first, parent first).
      const children = object.children;
      for (let i = children.length - 1; i >= 0; i--) { stack.push(children[i]!); within.push(inLate || late); }
    }
    this.visited += n;
    if (stack.length > 0) return false;
    const lights = this.lights; this.lights = this.nextLights; this.nextLights = lights;
    const casters = this.staticCasters; this.staticCasters = this.nextCasters; this.nextCasters = casters;
    const late = this.lateRoots; this.lateRoots = this.nextLate; this.nextLate = late;
    const all = this.allLights; this.allLights = this.nextAllLights; this.nextAllLights = all;
    const inhabitants = this.inhabitants; this.inhabitants = this.nextInhabitants; this.nextInhabitants = inhabitants;
    const meshes = this.casterMeshes; this.casterMeshes = this.nextCasterMeshes; this.nextCasterMeshes = meshes;
    this.lastCount = this.visited;
    this.walks++;
    return true;
  }
}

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
 * marked static walks the whole scene at once (`full`). It allocates nothing once its arrays have grown: the walk writes
 * its stack and lists by index and trims a list once, when the walk completes (second pass: emptying an array with
 * `length = 0` drops its store, so every walk grew its lists and stack again, 4.8 KB a frame at the hero).
 *
 * Round 27 (second pass): it also keeps every light, the car layer's inhabitants and the shadow-casting meshes, for the
 * other walkers of the scene (`censusOf`); `begun` counts the walks begun, so a reader that saw a change can wait for a
 * walk begun after it (`walks > begunThen`).
 *
 * Sixth pass: the least share was 512 objects, so Tokyo's 15.7k were walked every 31 frames, 0.08 ms of every frame on
 * the M1 Ultra, though the readers wait only after a change. Now the least share is 128 (175 a frame there: a walk in a
 * second and a half, as meant above), and a reader that starts waiting (reads `begun`) hurries the census: the walk under
 * way (begun before the read) is dropped unless another reader waits for it, and the walks go at a 30th of the scene a
 * frame until one begun after the read completes, so the wait is one walk of half a second (two when the walk under way
 * was another reader's), not up to two of 31 frames: LIGHT's marks and the car layer's plan come as soon as before or
 * sooner, at a third of the cost.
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
  /**
   * The number (in `begun`'s count) of the last walk that completed. Contract: a reader that reads `begun` at a change
   * holds a walk begun after it once `walks > begun-then`; a walk dropped by a whole walk delays no reader.
   */
  walks = 0;
  /**
   * Walks begun, the one under way included (a reader waits until `walks` passes the count read at a change). Reading it
   * starts a wait (sixth pass): the walk under way is dropped (unless a reader waits for it) and the next walks hurry
   * until one begun after the read completes.
   */
  get begun(): number {
    // The walk under way is dropped only when no reader waits for it: readers starting waits every frame (the car
    // layer's plan while chunks stream in) would otherwise drop every walk, and none would complete.
    if (this.top > 0 && this.hurryUntil < this.started) this.top = 0;
    if (this.hurryUntil < this.started + 1) this.hurryUntil = this.started + 1;
    return this.started;
  }
  /**
   * Round 27 (third pass): a course start or a seek (world.ts's reset, which builds the city's window whole) asked for
   * the whole scene: the readers that wait for a walk (LIGHT's marks) take it this frame instead, and the real pass walks
   * it whole on its next draw. After a reset the world no longer depends on where a walk stood: a fresh page's world (its
   * census mid-walk from the live race) and a rebuilt one agree (the switch proof at Irohazaka: 408 draws against 353).
   */
  wholeWanted = false;
  private nextLights: THREE.Light[] = [];
  private nextAllLights: THREE.Light[] = [];
  private nextInhabitants: THREE.Object3D[] = [];
  private nextCasterMeshes: THREE.Object3D[] = [];
  private nextCasters: THREE.Object3D[] = [];
  private nextLate: THREE.Object3D[] = [];
  private readonly stack: THREE.Object3D[] = [];
  private readonly within: boolean[] = [];
  /** The walk's stack height and its lists' lengths (written by index: their arrays keep their stores). */
  private top = 0;
  private counts = { lights: 0, all: 0, inhabitants: 0, meshes: 0, casters: 0, late: 0 };
  private scene: THREE.Object3D | null = null;
  private visited = 0;
  private lastCount = 0;
  /** Walks begun (`begun` without its side effect). */
  private started = 0;
  /** Walks hurry until the walk of this number completes (a reader waits for it). */
  private hurryUntil = 0;

  constructor(private readonly lateBit: number, private readonly framesPerWalk = 90, private readonly minimumStep = 128,
    private readonly hurriedFrames = 30) {}

  /** Stops publishing this census for its scene (the pass is disposed). */
  release(): void { if (this.scene && censuses.get(this.scene) === this) censuses.delete(this.scene); }

  /** Walks the whole scene now. */
  full(scene: THREE.Object3D): void { this.wholeWanted = false; this.begin(scene); this.advance(Infinity); }

  /** A reset: the scene is walked whole on the pass's next draw (see `wholeWanted`). */
  requestWhole(): void { this.wholeWanted = true; }

  /** One frame's share of the walk (a new scene is walked whole at once). True when a walk completed in this call. */
  step(scene: THREE.Object3D): boolean {
    if (scene !== this.scene) { this.full(scene); return true; }
    if (this.top === 0) this.begin(scene);
    return this.advance(this.stepSize);
  }

  /** The objects one `step` visits at most: a 90th of the scene, a 30th while a reader waits. */
  get stepSize(): number {
    const share = Math.max(this.minimumStep, Math.ceil(this.lastCount / this.framesPerWalk));
    return this.walks < this.hurryUntil ? Math.max(share, Math.ceil(this.lastCount / this.hurriedFrames)) : share;
  }

  private begin(scene: THREE.Object3D): void {
    if (this.scene !== scene) { this.release(); censuses.set(scene, this); }
    this.scene = scene;
    this.started++;
    const counts = this.counts;
    counts.lights = counts.all = counts.inhabitants = counts.meshes = counts.casters = counts.late = 0;
    this.visited = 0;
    this.stack[0] = scene; this.within[0] = false; this.top = 1;
  }

  private advance(budget: number): boolean {
    const stack = this.stack, within = this.within, counts = this.counts;
    let n = 0, top = this.top;
    while (top > 0 && n < budget) {
      top--;
      const object = stack[top]!, inLate = within[top]!;
      n++;
      const late = (object.layers.mask & this.lateBit) !== 0;
      if (late && !inLate) this.nextLate[counts.late++] = object;
      if ((object as THREE.Light).isLight) {
        this.nextAllLights[counts.all++] = object as THREE.Light;
        if (object.castShadow) this.nextLights[counts.lights++] = object as THREE.Light;
      } else {
        const mesh = (object as THREE.Mesh).isMesh;
        if (isStaticCaster(object) && (mesh || (object as THREE.Line).isLine || (object as THREE.Points).isPoints)) this.nextCasters[counts.casters++] = object;
        if (mesh && (object.castShadow || (object as THREE.InstancedMesh).isInstancedMesh)) this.nextCasterMeshes[counts.meshes++] = object;
        if (object.userData.pixelInhabitant === true) this.nextInhabitants[counts.inhabitants++] = object;
      }
      // Children in reverse, so they pop in order: the order of three's traverse (depth first, parent first).
      const children = object.children;
      for (let i = children.length - 1; i >= 0; i--) { stack[top] = children[i]!; within[top] = inLate || late; top++; }
    }
    this.top = top;
    this.visited += n;
    if (top > 0) return false;
    this.nextLights.length = counts.lights; this.nextCasters.length = counts.casters; this.nextLate.length = counts.late;
    this.nextAllLights.length = counts.all; this.nextInhabitants.length = counts.inhabitants; this.nextCasterMeshes.length = counts.meshes;
    const lights = this.lights; this.lights = this.nextLights; this.nextLights = lights;
    const casters = this.staticCasters; this.staticCasters = this.nextCasters; this.nextCasters = casters;
    const late = this.lateRoots; this.lateRoots = this.nextLate; this.nextLate = late;
    const all = this.allLights; this.allLights = this.nextAllLights; this.nextAllLights = all;
    const inhabitants = this.inhabitants; this.inhabitants = this.nextInhabitants; this.nextInhabitants = inhabitants;
    const meshes = this.casterMeshes; this.casterMeshes = this.nextCasterMeshes; this.nextCasterMeshes = meshes;
    this.lastCount = this.visited;
    // Review (third pass): the number of the walk that completed, not a count of completions. A whole walk drops the walk
    // under way (begun, never completed): counted, every dropped walk made each later wait one walk longer.
    this.walks = this.started;
    return true;
  }
}

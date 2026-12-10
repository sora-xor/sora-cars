import * as THREE from 'three';
import { isStaticCaster } from './shadows';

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
 */
export class SceneCensus {
  /** The last complete walk's shadow-casting lights (castShadow then: the pass checks it again every frame). */
  lights: THREE.Light[] = [];
  /** The last complete walk's static casters, in tree order. */
  staticCasters: THREE.Object3D[] = [];
  /** The last complete walk's outermost objects on the late layer (the scene itself if it is on it). */
  lateRoots: THREE.Object3D[] = [];
  /** Completed walks. */
  walks = 0;
  private nextLights: THREE.Light[] = [];
  private nextCasters: THREE.Object3D[] = [];
  private nextLate: THREE.Object3D[] = [];
  private readonly stack: THREE.Object3D[] = [];
  private readonly within: boolean[] = [];
  private scene: THREE.Object3D | null = null;
  private visited = 0;
  private lastCount = 0;

  constructor(private readonly lateBit: number, private readonly framesPerWalk = 90, private readonly minimumStep = 512) {}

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
    this.scene = scene;
    this.stack.length = 0; this.within.length = 0;
    this.nextLights.length = 0; this.nextCasters.length = 0; this.nextLate.length = 0;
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
      if ((object as THREE.Light).isLight) { if (object.castShadow) this.nextLights.push(object as THREE.Light); }
      else if (isStaticCaster(object) && ((object as THREE.Mesh).isMesh || (object as THREE.Line).isLine || (object as THREE.Points).isPoints))
        this.nextCasters.push(object);
      // Children in reverse, so they pop in order: the order of three's traverse (depth first, parent first).
      const children = object.children;
      for (let i = children.length - 1; i >= 0; i--) { stack.push(children[i]!); within.push(inLate || late); }
    }
    this.visited += n;
    if (stack.length > 0) return false;
    const lights = this.lights; this.lights = this.nextLights; this.nextLights = lights;
    const casters = this.staticCasters; this.staticCasters = this.nextCasters; this.nextCasters = casters;
    const late = this.lateRoots; this.lateRoots = this.nextLate; this.nextLate = late;
    this.lastCount = this.visited;
    this.walks++;
    return true;
  }
}

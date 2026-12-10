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
 * - every frame, the moving casters (everything else that casts on the main camera's layers: the cars, the people) are
 *   drawn into the light's own map and the cached static depth is merged into it (one fullscreen depth pass).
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

/** What a boxed signature keeps of a caster between frames: where it stood when judged, and its share then. */
interface Kept { frame: number; x: number; y: number; z: number; basis: number; version: number; count: number; share: number }

/**
 * Round 27 (FRAME second pass): the static map's signature counting only what can reach its light's shadow box (exported
 * for tests). `staticCasterSignature` changed whenever any static caster changed anywhere: world.ts recycles its rails,
 * posts and lamps every few metres (their instanced batches rewritten, the instances near the car the same), the city
 * shows and hides chunks far off, and each redrew the cached map (a third of a dawn drive's 169 redraws in 1500 frames,
 * each +0.9 ms of CPU). Here a caster whose world bounding sphere lies wholly outside the light's box (across it, or
 * before its near plane or past its far one: three's shadow draw culls it) adds nothing, and an instanced batch adds its
 * instances inside the box, each by its own frame and in any order, so a refill that shifts or replaces instances far off
 * leaves the signature as it was. Shares are summed (order-free): the census's list order may change as chunks stream.
 * A caster's box membership and share are kept until the light's frame or the caster's place changes (a batch's also
 * until its matrices or count change), so a frame reads four numbers a caster and allocates nothing.
 */
export function createBoxedSignature() {
  const frameKey: number[] = [], lastKey: number[] = [];
  let frameVersion = 0;
  const view = new THREE.Matrix4(), look = new THREE.Matrix4(), eye = new THREE.Vector3(), target = new THREE.Vector3();
  const centre = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), instance = new THREE.Matrix4(), composed = new THREE.Matrix4();
  const box = { left: 0, right: 0, top: 0, bottom: 0, near: 0, far: 0 };
  const kept = new WeakMap<THREE.Object3D, Kept>();
  /** The world sphere (centre in `centre`, radius returned) of `geometry` under the matrix elements `e`. */
  const sphereIn = (geometry: THREE.BufferGeometry, e: ArrayLike<number>): number => {
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const s = geometry.boundingSphere!, c = s.center;
    centre.set(c.x * e[0]! + c.y * e[4]! + c.z * e[8]! + e[12]!, c.x * e[1]! + c.y * e[5]! + c.z * e[9]! + e[13]!,
      c.x * e[2]! + c.y * e[6]! + c.z * e[10]! + e[14]!);
    const sx = Math.hypot(e[0]!, e[1]!, e[2]!), sy = Math.hypot(e[4]!, e[5]!, e[6]!), sz = Math.hypot(e[8]!, e[9]!, e[10]!);
    return s.radius * Math.max(sx, sy, sz);
  };
  /** Whether the sphere at `centre` reaches the light's box. */
  const reaches = (radius: number): boolean => {
    centre.applyMatrix4(view);
    return centre.x + radius >= box.left && centre.x - radius <= box.right && centre.y + radius >= box.bottom
      && centre.y - radius <= box.top && -centre.z + radius >= box.near && -centre.z - radius <= box.far;
  };
  /** A caster's share now: an object's own if its sphere reaches the box, a batch's the sum of its instances that do. */
  const shareOf = (object: THREE.Object3D, geometry: THREE.BufferGeometry): number => {
    const batch = (object as THREE.InstancedMesh).isInstancedMesh ? object as THREE.InstancedMesh : null;
    if (!batch) return reaches(sphereIn(geometry, object.matrixWorld.elements)) ? placeHash(object.id * 7 + 1, object.matrixWorld.elements, 0) : 0;
    let share = 0;
    const a = batch.instanceMatrix.array as ArrayLike<number>;
    for (let k = 0; k < batch.count; k++) {
      instance.fromArray(a, k * 16); composed.multiplyMatrices(object.matrixWorld, instance);
      if (reaches(sphereIn(geometry, composed.elements))) share = (share + placeHash(object.id * 7 + 3, composed.elements, 0)) % MODULUS;
    }
    return share;
  };
  return function boxedCasterSignature(casters: readonly THREE.Object3D[], scene: THREE.Object3D, light: THREE.Light): number {
    const shadow = (light as CastingLight).shadow!, camera = shadow.camera as THREE.OrthographicCamera;
    shadowFrameKey(light, frameKey);
    let moved = frameKey.length !== lastKey.length;
    for (let i = 0; !moved && i < frameKey.length; i++) moved = frameKey[i] !== lastKey[i];
    if (moved) {
      lastKey.length = 0; for (const v of frameKey) lastKey.push(v);
      frameVersion++;
      // The shadow camera as three places it (LightShadow.updateMatrices): at the light, looking at its target.
      eye.setFromMatrixPosition(light.matrixWorld);
      const aim = (light as CastingLight).target;
      if (aim) target.setFromMatrixPosition(aim.matrixWorld); else target.set(eye.x, eye.y - 1, eye.z);
      look.lookAt(eye, target, camera.up ?? up).setPosition(eye);
      view.copy(look).invert();
      box.left = camera.left ?? -1; box.right = camera.right ?? 1; box.top = camera.top ?? 1; box.bottom = camera.bottom ?? -1;
      box.near = camera.near; box.far = camera.far;
    }
    let hash = 0;
    for (let i = 0; i < casters.length; i++) {
      const object = casters[i]!;
      const geometry = (object as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
      if (!geometry || !object.castShadow) continue;
      const e = object.matrixWorld.elements, basis = e[0]! + e[1]! * 3 + e[2]! * 5 + e[4]! * 7 + e[5]! * 11 + e[6]! * 13 + e[8]! * 17
        + e[9]! * 19 + e[10]! * 23;
      const batch = (object as THREE.InstancedMesh).isInstancedMesh ? object as THREE.InstancedMesh : null;
      const version = batch ? batch.instanceMatrix.version : 0, count = batch ? batch.count : 0;
      let k = kept.get(object);
      if (!k || k.frame !== frameVersion || k.x !== e[12] || k.y !== e[13] || k.z !== e[14] || k.basis !== basis
        || k.version !== version || k.count !== count) {
        const share = shareOf(object, geometry);
        if (k) { k.frame = frameVersion; k.x = e[12]!; k.y = e[13]!; k.z = e[14]!; k.basis = basis; k.version = version; k.count = count; k.share = share; }
        else kept.set(object, k = { frame: frameVersion, x: e[12]!, y: e[13]!, z: e[14]!, basis, version, count, share });
      }
      if (k.share === 0 || !shown(object, scene)) continue;
      hash = (hash + k.share) % MODULUS;
    }
    return hash;
  };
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
      const last = frames.get(light);
      const moved = !last || key.some((value, i) => value !== last[i]);
      if (moved) frames.set(light, key.slice());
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
    /** After the shadow maps: each static light's cached static depth merged into its map. */
    merge(lights: readonly THREE.Light[]): void {
      const autoClear = renderer.autoClear, previous = renderer.getRenderTarget();
      renderer.autoClear = false;
      try {
        for (const light of lights) {
          const map = (light as CastingLight).shadow!.map, cache = targets.get(light);
          if (!map || !cache || cache.width !== map.width || cache.height !== map.height) continue;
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

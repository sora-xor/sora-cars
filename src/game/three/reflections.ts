import * as THREE from 'three';
import type { TreeBatch } from './tree-batch';
import type { UnderstoryField } from './undergrowth';
import type { BlockSurfaces } from './period-city/block-surfaces';
import { releaseRealLocalProbe, useRealLocalProbe, type RealLocalProbe, type RealFrame } from './real/frame';
import { isRealPicture } from './graphics';
import { RearView } from './real/rear-view';
import { realOptions } from './real/options';

/** The real picture's probe cadence (real/pass.ts registers `pipeline.probeEvery`); other pictures ignore it. */
const pipelineValues = realOptions('pipeline', {}) as Partial<Record<'probeEvery', number>>;
/** The real picture rests between capture steps only while the capture would still finish within this share of the
 * influence radius (a margin for uneven frame times and acceleration). */
const REST_REACH = 0.75;

export interface LocalReflectionOptions {
  /** Reuse the street buffers with the reflection camera's own visibility. */
  surfaces?: () => BlockSurfaces;
  street?: () => Pick<import('./period-city').PeriodCity, 'beginTrees' | 'endTrees'>;
  forest?: Pick<import('./forest-mass').ForestMass, 'beginView' | 'endView'>;
  /** 128 resolves nearby architecture at the cars' authored paint/glass roughness. */
  resolution?: 128 | 256;
  /** Minimum travel before another six-face capture begins. */
  updateDistance?: number;
  /** Refresh stationary cars when roadside lighting changes. Seconds. */
  updateInterval?: number;
  /** Cars beyond this radius retain the scene's distant HDR environment. */
  influenceRadius?: number;
}

export interface LocalReflectionUpdate {
  stage: 'idle' | 'capture' | 'filter';
  face: number;
  ready: boolean;
  generations: number;
}

export interface LocalCarReflections {
  /** Compile capture-context programs without drawing a reflection face. */
  prepare(scene: THREE.Scene, cars: readonly THREE.Object3D[]): Promise<void>;
  /** Call once per displayed frame, after moving scenery/cars and before the beauty pass.
   * Position is the centre of the followed car, at its glazing height (about 1.1 m).
   * Each call renders at most ONE cubemap face, or filters an already complete cube.
   * Changing giWorld restarts capture even at a fixed pose and time.
   * Round 27 (CARS): `sky` (the real picture's; undefined in the others) moves on whenever the real sky's light changes
   * in place (a rebuild swapped in, its cross-fade over): a capture begins again at once, the last one bound meanwhile.
   */
  update(scene: THREE.Scene, cars: readonly THREE.Object3D[], position: THREE.Vector3, time: number, trees?: TreeBatch,
    giWorld?: number, sky?: number, cover?: UnderstoryField): LocalReflectionUpdate;
  /** Single rearward traffic view for the driver's lenses, with the same state isolation as a cube face. */
  rear(scene: THREE.Scene, frame: RealFrame, seconds: number, rainViewport: THREE.Vector2, trees?: TreeBatch): THREE.Texture | null;
  /** Discard the old location after changing courses, without reallocating targets. */
  invalidate(): void;
  /**
   * Shader warm-up: runs `compile` once with every car's reflective materials on the scene environment and once
   * bound to this probe, then restores them. Both bindings' programs then exist before a car crosses the
   * influence radius, which otherwise compiled the paint and glass mid-race (300-400 ms stalls just after GO).
   */
  warm(scene: THREE.Scene, cars: readonly THREE.Object3D[], compile: () => void): void;
  dispose(): void;
}

interface MaterialBinding {
  map: THREE.Texture | null;
  rotation: THREE.Euler;
  active: boolean;
}

// These three scene-root rows have fixed local bounds. The cloth moves
// at most 31 mm inside the allowance below. Rails already select a range
// for each lens in their own onBeforeRender hook.
const roadside = new Set(['Instanced street lamps', '沿道放送 / SORA', 'SORA Motor Club • roadside banners']);

function visibleBranch(object: THREE.Object3D): boolean {
  for (let node: THREE.Object3D | null = object; node; node = node.parent) if (!node.visible) return false;
  return true;
}

/** A small, amortized HDR probe for the nearby cars. The scene itself continues
 * to use the source HDR: neither reflected cars nor a previous probe can feed
 * back into this capture. PMREM is generated only after all six faces exist.
 */
export function createLocalCarReflections(renderer: THREE.WebGLRenderer, options: LocalReflectionOptions = {}): LocalCarReflections {
  const rear = new RearView();
  const rows: THREE.InstancedMesh[] = [], counts: number[] = [];
  const clip = new THREE.Matrix4(), instance = new THREE.Matrix4(), bounds = new THREE.Sphere(), view = new THREE.Frustum();

  // A street row can stretch for hundreds of metres. Each face only needs
  // the prefix through the last intersecting instance. Keep the exact slot
  // order, per-instance attributes and full bounds used for draw sorting.
  function trimRows(scene: THREE.Scene, lens: THREE.Camera): void {
    if (scene.matrixWorldAutoUpdate) return; // the renderer still has to place these objects
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      if (row.parent !== scene || !row.visible || !row.layers.test(lens.layers) || row.children.length ||
          row.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender || !row.count) continue;
      if (!row.boundingSphere) row.computeBoundingSphere();
      const sphere = row.geometry.boundingSphere;
      if (!sphere) continue;
      clip.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse).multiply(row.matrixWorld);
      view.setFromProjectionMatrix(clip, lens.coordinateSystem, lens.reversedDepth);
      let end = row.count;
      while (end) {
        row.getMatrixAt(end - 1, instance);
        bounds.copy(sphere);
        bounds.radius += .06;
        if (view.intersectsSphere(bounds.applyMatrix4(instance))) break;
        end--;
      }
      if (end === row.count) continue;
      counts[i] = row.count;
      row.count = end;
      if (!end) row.visible = false;
    }
  }
  function drawCapture(scene: THREE.Scene, camera: THREE.Camera): void {
    const blocks = options.surfaces?.();
    try {
      blocks?.begin(scene, camera);
      trimRows(scene, camera);
      options.forest?.beginView(scene, camera);
      options.street?.().beginTrees(camera);
      renderer.render(scene, camera);
    } finally {
      options.forest?.endView();
      options.street?.().endTrees();
      for (let i = 0; i < counts.length; i++) if (counts[i]) {
        rows[i]!.count = counts[i]!;
        rows[i]!.visible = true;
      }
      counts.length = 0;
      blocks?.end(scene);
    }
  }
  const resolution = options.resolution ?? 128;
  const updateDistanceSq = (options.updateDistance ?? 2.5) ** 2;
  const interval = options.updateInterval ?? 0.5;
  const influenceRadiusSq = (options.influenceRadius ?? 24) ** 2;
  const cube = new THREE.WebGLCubeRenderTarget(resolution, {
    type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    generateMipmaps: false, depthBuffer: true, stencilBuffer: false,
  });
  cube.texture.name = 'SORA local reflection HDR capture';
  cube.texture.colorSpace = THREE.LinearSRGBColorSpace;
  const camera = new THREE.CubeCamera(0.15, 160, cube);
  camera.coordinateSystem = renderer.coordinateSystem;
  camera.updateCoordinateSystem();
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileCubemapShader();
  let filtered: THREE.WebGLRenderTarget | null = null;
  let disposed = false, face = -1, generations = 0, lastStart = -Infinity, rested = 0;
  /** The real picture's measured travel per update: calls since the capture began, metres from its position per call. */
  let captureCalls = 0, stride = 0;
  let sourceScene: THREE.Scene | null = null;
  let sourceEnvironment: THREE.Texture | null = null;
  let sourceGiWorld = 1;
  /**
   * Round 27 (CARS): the real sky's state at the last capture's start. Its rebuilds relight the street through the one
   * environment texture (never a new one), so a probe captured while one was spread over frames or fading in held the
   * old sky until the clock or the car moved, which a still frame never does: a white car read near black under Tokyo's
   * rainy dawn on a fresh load (the day body floor fades out on cells that dark) and cream once another scene was shot.
   */
  let sourceSky: number | undefined;
  /** The scene's LODs, gathered once per six-face capture rather than by walking the whole scene every face. */
  const captureLods: THREE.LOD[] = [];
  const lodAuto: (boolean | undefined)[] = [], levels: boolean[] = [], visibility: boolean[] = [];
  const capturedPosition = new THREE.Vector3(Infinity, Infinity, Infinity);
  const publishedPosition = new THREE.Vector3(Infinity, Infinity, Infinity);
  const worldPosition = new THREE.Vector3();
  const bindings = new Map<THREE.MeshStandardMaterial, MaterialBinding>();
  const materialCache = new WeakMap<THREE.Object3D, THREE.MeshStandardMaterial[]>();
  const viewport = new THREE.Vector4(), scissor = new THREE.Vector4(), clearColor = new THREE.Color();

  function carMaterials(car: THREE.Object3D): THREE.MeshStandardMaterial[] {
    const existing = materialCache.get(car); if (existing) return existing;
    const found = new Set<THREE.MeshStandardMaterial>();
    car.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (!(material instanceof THREE.MeshStandardMaterial)) continue;
        if (/^(Primary|Secondary|Windows|Paint [12]|Glass|Rim|Chrome|Mirror)/.test(material.name)
          || /^Coupe (paint|shade|accent|alloy|chrome|glass)$/.test(object.name)) found.add(material);
      }
    });
    const result = [...found]; materialCache.set(car, result); return result;
  }

  function restoreMaterial(material: THREE.MeshStandardMaterial, binding: MaterialBinding): void {
    // Leave a caller's subsequent explicit replacement alone.
    if (material.envMap !== filtered?.texture) return;
    material.envMap = binding.map;
    material.envMapRotation.copy(binding.rotation);
    material.needsUpdate = true;
  }

  function releaseInactive(binding: MaterialBinding, material: THREE.MeshStandardMaterial): void {
    if (binding.active) binding.active = false;
    else { restoreMaterial(material, binding); bindings.delete(material); }
  }

  function bindCars(cars: readonly THREE.Object3D[]): void {
    if (filtered && Number.isFinite(publishedPosition.x)) for (const car of cars) {
      car.getWorldPosition(worldPosition);
      if (worldPosition.distanceToSquared(publishedPosition) > influenceRadiusSq) continue;
      for (const material of carMaterials(car)) {
        const binding = bindings.get(material);
        if (binding) binding.active = true;
        else bindings.set(material, { map: material.envMap, rotation: material.envMapRotation.clone(), active: true });
        if (material.envMap === filtered.texture) continue;
        material.envMap = filtered.texture;
        // Captured directions are already in world space, unlike the rotated source HDR.
        material.envMapRotation.set(0, 0, 0);
        material.needsUpdate = true;
      }
    }
    bindings.forEach(releaseInactive);
  }

  function withCaptureState(scene: THREE.Scene, cars: readonly THREE.Object3D[], operation: () => void,
    lodSources: readonly THREE.LOD[] = []): void {
    const target = renderer.getRenderTarget(), cubeFace = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
    renderer.getViewport(viewport); renderer.getScissor(scissor); renderer.getClearColor(clearColor);
    // The renderer's output colour space is left alone: a render target always receives linear light, and three.js
    // keys every program on that setting, so changing it compiled each captured material a second time.
    const state = {
      scissorTest: renderer.getScissorTest(), clearAlpha: renderer.getClearAlpha(),
      autoClear: renderer.autoClear, color: renderer.autoClearColor, depth: renderer.autoClearDepth,
      stencil: renderer.autoClearStencil, xr: renderer.xr.enabled, toneMapping: renderer.toneMapping,
      shadowAuto: renderer.shadowMap.autoUpdate,
      shadowNeeds: renderer.shadowMap.needsUpdate, backgroundIntensity: scene.backgroundIntensity,
    };
    for (let i = 0; i < cars.length; i++) visibility[i] = cars[i]!.visible;
    let levelCount = 0;
    // Select one authored LOD even for trees outside the beauty camera's view.
    // Never call LOD.update(): its cached current level belongs to that camera.
    for (let i = 0; i < lodSources.length; i++) {
      const object = lodSources[i]!;
      // Check each face, after any enclosing LOD has selected its level.
      // A hazard can return to the scenery window during one capture.
      if (object.parent === null || !visibleBranch(object)) { lodAuto[i] = undefined; continue; }
      lodAuto[i] = object.autoUpdate;
      object.autoUpdate = false;
      object.getWorldPosition(worldPosition);
      const chosen = object.getObjectForDistance(worldPosition.distanceTo(capturedPosition));
      for (const level of object.levels) {
        levels[levelCount++] = level.object.visible;
        level.object.visible = level.object === chosen;
      }
    }
    try {
      for (const car of cars) car.visible = false;
      renderer.xr.enabled = false;
      renderer.autoClear = renderer.autoClearColor = renderer.autoClearDepth = renderer.autoClearStencil = true;
      renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setScissorTest(false);
      // Reflection radiance follows the source environment, independent of the
      // artistic dimming used only for the directly visible background.
      scene.backgroundIntensity = scene.environmentIntensity;
      operation();
    } finally {
      for (let i = 0; i < cars.length; i++) cars[i]!.visible = visibility[i]!;
      levelCount = 0;
      for (let i = 0; i < lodSources.length; i++) {
        const lod = lodSources[i]!;
        if (lodAuto[i] === undefined) continue;
        lod.autoUpdate = lodAuto[i]!;
        for (const level of lod.levels) level.object.visible = levels[levelCount++]!;
      }
      scene.backgroundIntensity = state.backgroundIntensity;
      renderer.setRenderTarget(target, cubeFace, mip);
      renderer.setViewport(viewport); renderer.setScissor(scissor); renderer.setScissorTest(state.scissorTest);
      renderer.setClearColor(clearColor, state.clearAlpha);
      renderer.autoClear = state.autoClear; renderer.autoClearColor = state.color;
      renderer.autoClearDepth = state.depth; renderer.autoClearStencil = state.stencil;
      renderer.xr.enabled = state.xr; renderer.toneMapping = state.toneMapping;
      renderer.shadowMap.autoUpdate = state.shadowAuto; renderer.shadowMap.needsUpdate = state.shadowNeeds;
    }
  }

  function invalidate(): void {
    rear.invalidate();
    face = -1; lastStart = -Infinity;
    publishedPosition.set(Infinity, Infinity, Infinity);
    for (const [material, binding] of bindings) restoreMaterial(material, binding);
    bindings.clear();
  }

  /**
   * The real picture's steps per capture step during a capture (`pipeline.probeEvery`; review 3 #3). Moving out of the
   * influence radius before the filter discards every unfinished face, and at racing speed on a slower machine (the one
   * the quality ladder serves) a resting capture never finished: 225 km/h at 30 fps published nothing in 300 frames. So
   * a step rests only while the capture, at the travel per call measured since it began (else the last capture's),
   * would still be filtered within REST_REACH of the radius; otherwise it steps on every call, as the other pictures do.
   */
  function realCadence(position: THREE.Vector3): number {
    const every = Math.max(1, Math.round(pipelineValues.probeEvery ?? 1));
    if (every === 1) return every;
    const travelled = capturedPosition.distanceTo(position), calls = captureCalls++;
    if (calls > 0) stride = travelled / calls;
    // The call that would filter if this one rests: the rest of this step's wait, then a full wait per later step.
    const filterCall = every - rested - 1 + (6 - face) * every;
    return travelled + filterCall * stride <= REST_REACH * Math.sqrt(influenceRadiusSq) ? every : 1;
  }

  // The real picture's reflections take this probe for rays that miss on screen (real/frame.ts).
  const published: { texture: THREE.Texture; position: THREE.Vector3; radius: number } = {
    texture: cube.texture, position: publishedPosition, radius: Math.sqrt(influenceRadiusSq),
  };
  const probeSource = (): RealLocalProbe | null => {
    if (!filtered || generations === 0 || !Number.isFinite(publishedPosition.x)) return null;
    published.texture = filtered.texture;
    return published;
  };
  useRealLocalProbe(probeSource);

  return {
    async prepare(scene, cars) {
      const pending: Promise<unknown>[] = [];
      withCaptureState(scene, cars, () => {
        renderer.setRenderTarget(cube, 0, 0);
        pending.push(renderer.compileAsync(scene, camera.children[0] as THREE.PerspectiveCamera));
      });
      await Promise.all(pending);
    },
    update(scene, cars, position, time, trees, giWorld = 1, sky, cover) {
      const result = (stage: LocalReflectionUpdate['stage'], renderedFace = -1): LocalReflectionUpdate =>
        ({ stage, face: renderedFace, ready: Number.isFinite(publishedPosition.x), generations });
      if (disposed || !Number.isFinite(position.lengthSq()) || !Number.isFinite(time)) return result('idle');
      if (sourceScene !== scene || sourceEnvironment !== scene.environment || !Object.is(giWorld, sourceGiWorld) || time < lastStart
        || face >= 0 && capturedPosition.distanceToSquared(position) > influenceRadiusSq) {
        invalidate(); sourceScene = scene; sourceEnvironment = scene.environment; sourceGiWorld = giWorld;
      }
      if (sky !== undefined && sky !== sourceSky) { sourceSky = sky; face = -1; lastStart = -Infinity; }
      if (face < 0 && (generations === 0 || !Number.isFinite(publishedPosition.x)
        || time - lastStart >= interval || publishedPosition.distanceToSquared(position) >= updateDistanceSq)) {
        capturedPosition.copy(position); camera.position.copy(position); camera.updateMatrixWorld(true);
        lastStart = time; face = 0; captureCalls = 0;
        captureLods.length = rows.length = 0;
        // Not inside the cars (hidden while a face is drawn) nor the tree batch's source trees (nothing in them draws:
        // the batch places its own instances for each face), which hold most of the scene's LODs.
        const skipped = new Set<THREE.Object3D>(cars);
        const gather = (child: THREE.Object3D) => {
          if (skipped.has(child) || trees?.holdsOnlySources(child)) return;
          if (child instanceof THREE.LOD) captureLods.push(child);
          // Skip leaf meshes without a prototype walk. Keep hidden branches
          // in the list in case they become visible during the capture.
          const children = child.children;
          for (let i = 0; i < children.length; i++) {
            const node = children[i]!;
            if (node.children.length || (node as THREE.LOD).isLOD) gather(node);
          }
        };
        for (const root of scene.children) {
          if (root instanceof THREE.InstancedMesh && roadside.has(root.name)) rows.push(root);
          if (root.children.length || (root as THREE.LOD).isLOD) gather(root);
        }
      }
      // The real picture renders a face (or filters) on every `probeEvery`-th call of a capture: the probe's face render,
      // its capture state and the filter were 2.9 ms of CPU a frame while driving (output/r26/perf/pipe-cpu-h.txt); fast
      // enough to leave the capture radius first, it steps on every call (realCadence).
      const every = face >= 0 && isRealPicture() ? realCadence(position) : 1;
      if (every > 1 && ++rested < every) { bindCars(cars); return result('idle'); }
      rested = 0;
      if (face === 6) {
        withCaptureState(scene, cars, () => { filtered = pmrem.fromCubemap(cube.texture, filtered); });
        filtered!.texture.name = 'SORA local reflection roughness-filtered radiance';
        publishedPosition.copy(capturedPosition); generations++; face = -1;
        bindCars(cars); return result('filter');
      }
      bindCars(cars);
      if (face < 0) return result('idle');
      const renderedFace = face;
      withCaptureState(scene, cars, () => {
        renderer.setRenderTarget(cube, renderedFace, 0);
        renderer.setViewport(0, 0, resolution, resolution);
        const faceCamera = camera.children[renderedFace] as THREE.PerspectiveCamera;
        const renderFace = () => drawCapture(scene, faceCamera);
        const draw = cover ? () => cover.renderReflectionFace(faceCamera, renderFace) : renderFace;
        if (trees) trees.renderReflectionFace(faceCamera, draw); else draw();
      }, captureLods);
      face++;
      return result('capture', renderedFace);
    },
    rear(scene, frame, seconds, rainViewport, trees) {
      if (disposed) return null;
      return rear.prepare(frame, seconds, (camera, target, car) => {
        withCaptureState(scene, [car], () => {
          renderer.setRenderTarget(target);
          const draw = () => drawCapture(scene, camera);
          // Rain and tyre droplets use the same viewport to conserve the
          // energy of subpixel streaks. Restore it for the main camera.
          const { x, y } = rainViewport;
          rainViewport.set(target.width, target.height);
          try { if (trees) trees.renderReflectionFace(camera, draw); else draw(); }
          finally { rainViewport.set(x, y); }
        }, captureLods);
      });
    },
    invalidate,
    warm(scene, cars, compile) {
      if (disposed) { compile(); return; }
      // Any radiance of the probe's size keys the bound programs; the first capture overwrites it.
      if (!filtered) withCaptureState(scene, cars, () => { filtered = pmrem.fromCubemap(cube.texture); });
      const probe = filtered!.texture;
      const materials = [...new Set(cars.flatMap(car => carMaterials(car)))];
      const current = materials.map(material => material.envMap);
      try {
        for (const material of materials)
          material.envMap = bindings.get(material)?.map ?? (material.envMap === probe ? null : material.envMap);
        compile();
        for (const material of materials) material.envMap = probe;
        compile();
      } finally {
        materials.forEach((material, i) => { material.envMap = current[i]!; });
      }
    },
    dispose() {
      if (disposed) return;
      invalidate(); disposed = true; releaseRealLocalProbe(probeSource); cube.dispose(); rear.dispose(); filtered?.dispose(); pmrem.dispose();
      sourceScene = null; sourceEnvironment = null;
    },
  };
}

import * as THREE from 'three';
import { createCinematicPass } from '../cinematic';
import type { CarLayer, CarLayerModule, CarLayerOutput } from './car-contract';
import { fallbackCarLayer } from './car-fallback';
import { realLight } from './frame';
import { colourTarget, Fullscreen, fullscreenMaterial } from './fullscreen';
import { realSsrOn } from './gloss';
import { realOptions } from './options';
import { composeFragment, OUTPUT_FRAGMENT, RESOLVE_FRAGMENT } from './pipeline-glsl';

/**
 * The real picture: a photorealistic world at display resolution with the cars kept as pixel art on purpose.
 * Same contract as the cinematic and pixel-art passes; `RaceWorld` calls it while `isRealPicture()` holds.
 */
export interface RealPass {
  /** Prepare the active scene and the pass's own programs without drawing a frame. */
  prepare(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, time: number): Promise<void>;
  /** Dimensions are physical output pixels. The caller owns camera projection. */
  render(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, time: number): void;
  /** The cars (one group each): drawn as the pixel-art layer, never by the photorealistic world pass. */
  setMovers(objects: readonly THREE.Object3D[]): void;
  /** A course change, seek or camera cut: drop every temporal history. */
  resetHistory(): void;
  dispose(): void;
}

// CARS' pixel-art layer when it is on the branch (real/car-layer.ts), else PIPELINE's minimal stand-in.
const carModules = import.meta.glob<CarLayerModule>('./car-layer.ts', { eager: true });
const carModule: CarLayerModule = Object.values(carModules)[0] ?? fallbackCarLayer;

/** Live switches: `window.__soraReal.configure('pipeline', {...})`. */
export const pipelineOptions = realOptions('pipeline', {
  /** World resolution as a share of the output (linear); 0 = the dynamic controller. */
  scale: 1,
  /** World anti-aliasing: 0 none, 1 spatial edge filter. */
  aa: 1,
  /** Tone map: 0 Neutral, 1 ACES filmic, 2 AgX. */
  tone: 1,
  /** Multiplier on LIGHT's per-mood exposure. */
  exposure: 1.3,
  /** Fine grain amplitude (display units) and vignette depth. */
  grain: 0.012,
  vignette: 0.22,
});

function halfFloatRenderable(renderer: THREE.WebGLRenderer): boolean {
  return renderer.capabilities.isWebGL2 !== false
    && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
}

/** Real frame: world (no cars, linear HDR, depth) -> edge filter -> pixel cars -> tone map. */
export function createRealPass(renderer: THREE.WebGLRenderer): RealPass {
  // Without renderable half floats there is no HDR world target: keep the cinematic frame (still the real materials).
  if (!halfFloatRenderable(renderer)) {
    const cinematic = createCinematicPass(renderer);
    return {
      prepare: (scene, camera, width, height, time) => cinematic.prepare(scene, camera, width, height, time),
      render: (scene, camera, width, height, time) => cinematic.render(scene, camera, width, height, time),
      setMovers: () => {}, resetHistory: () => {}, dispose: () => cinematic.dispose(),
    };
  }

  const carLayer: CarLayer = carModule.createCarLayer(renderer);
  const fullscreen = new Fullscreen();

  // World: linear HDR, alpha = 1 - gloss, sampleable depth; allocated at output size, drawn in a scaled viewport.
  const worldDepth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  worldDepth.name = 'SORA real world depth';
  worldDepth.minFilter = worldDepth.magFilter = THREE.NearestFilter;
  const world = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: true, depthTexture: worldDepth, stencilBuffer: false, generateMipmaps: false, samples: 0,
  });
  world.texture.name = 'SORA real world HDR';
  world.texture.colorSpace = THREE.LinearSRGBColorSpace;
  const resolved = colourTarget('SORA real resolved world');
  const composed = colourTarget('SORA real composed HDR');

  const worldRect = new THREE.Vector4(1, 1, 1, 1);
  const projection = new THREE.Vector2();
  const resolve = fullscreenMaterial('SORA real resolve', RESOLVE_FRAGMENT, {
    worldColor: { value: world.texture }, worldRect: { value: worldRect }, edgeFilter: { value: 1 },
  });
  const composeUniforms: Record<string, THREE.IUniform> = {
    resolved: { value: resolved.texture }, worldDepth: { value: worldDepth }, worldRect: { value: worldRect },
    projection: { value: projection },
  };
  const compose = fullscreenMaterial('SORA real compose', composeFragment(carModule.CAR_LAYER_GLSL), composeUniforms);
  const exposure = new THREE.Vector3(1, 1, 1);
  const outputSize = new THREE.Vector2(1, 1);
  const output = fullscreenMaterial('SORA real output', OUTPUT_FRAGMENT, {
    hdr: { value: composed.texture }, exposure: { value: exposure }, tone: { value: 1 }, grain: { value: 0 },
    vignette: { value: 0 }, frame: { value: 0 }, resolution: { value: outputSize }, toneMappingExposure: { value: 1 },
  });
  const materials = [resolve, compose, output];

  const drawingBuffer = new THREE.Vector2();
  const savedViewport = new THREE.Vector4(), savedScissor = new THREE.Vector4();
  const savedClearColor = new THREE.Color();
  const shadowLights: THREE.Light[] = [];
  let outputWidth = 0, outputHeight = 0, frame = 0, disposed = false, compiling: Promise<unknown>[] | null = null;
  let carOutput: CarLayerOutput | null = null;

  function resize(width: number, height: number) {
    if (width === outputWidth && height === outputHeight) return;
    outputWidth = width; outputHeight = height;
    world.setSize(width, height);
    resolved.setSize(width, height);
    composed.setSize(width, height);
    outputSize.set(width, height);
  }

  /** The cars must cast into the world: render the shadow maps with them visible, before they hide. */
  function renderShadows(scene: THREE.Scene, camera: THREE.Camera): boolean {
    const shadows = renderer.shadowMap;
    if (!shadows.enabled || !(shadows.autoUpdate || shadows.needsUpdate)) return false;
    shadowLights.length = 0;
    for (const child of scene.children) {
      const light = child as THREE.Light;
      if (light.isLight && light.castShadow && light.visible && light.layers.test(camera.layers)) shadowLights.push(light);
    }
    if (compiling === null && shadowLights.length > 0) shadows.render(shadowLights, scene, camera);
    return true;
  }

  function draw(scene: THREE.Scene, camera: THREE.Camera, time: number) {
    const sceneScale = THREE.MathUtils.clamp(pipelineOptions.scale > 0 ? pipelineOptions.scale : 1, 0.25, 1);
    const worldWidth = Math.max(1, Math.round(outputWidth * sceneScale)), worldHeight = Math.max(1, Math.round(outputHeight * sceneScale));
    worldRect.set(worldWidth / outputWidth, worldHeight / outputHeight, 1 / outputWidth, 1 / outputHeight);
    world.viewport.set(0, 0, worldWidth, worldHeight);
    world.scissor.set(0, 0, worldWidth, worldHeight);
    world.scissorTest = sceneScale < 1;
    projection.set(camera.projectionMatrix.elements[10]!, camera.projectionMatrix.elements[14]!);

    // 1. Shadows with the cars, then the world without them (shadow maps reused, never re-rendered).
    const shadows = renderer.shadowMap, shadowAuto = shadows.autoUpdate, shadowNeeds = shadows.needsUpdate;
    if (renderShadows(scene, camera)) { shadows.autoUpdate = false; shadows.needsUpdate = false; }
    try {
      const restoreCars = carLayer.hideForWorld();
      try {
        renderer.setRenderTarget(world);
        renderer.setClearColor(0x000000, 1);
        renderer.clear(true, true, false);
        renderer.render(scene, camera);
      } finally { restoreCars(); }
      // 2. The pixel-art cars, unjittered, at their art grid.
      carOutput = carLayer.render(scene, camera, outputWidth, outputHeight, time);
    } finally { shadows.autoUpdate = shadowAuto; shadows.needsUpdate = shadowNeeds; }

    // 3. World anti-aliasing and scale to output size.
    resolve.uniforms.edgeFilter!.value = pipelineOptions.aa > 0 ? 1 : 0;
    fullscreen.draw(renderer, resolve, resolved);
    // 4. The cars over the world at output size.
    carModule.bindCarLayer(composeUniforms, carOutput);
    fullscreen.draw(renderer, compose, composed);
    // 5. Exposure, the one tone map, grade, grain to the canvas.
    const light = realLight();
    exposure.copy(light.white).multiplyScalar(light.exposure * pipelineOptions.exposure);
    output.uniforms.tone!.value = Math.round(THREE.MathUtils.clamp(pipelineOptions.tone, 0, 2));
    output.uniforms.grain!.value = pipelineOptions.grain;
    output.uniforms.vignette!.value = pipelineOptions.vignette;
    output.uniforms.frame!.value = frame++ % 4096;
    renderer.setViewport(0, 0, outputWidth, outputHeight);
    fullscreen.draw(renderer, output, null);
  }

  return {
    async prepare(scene, camera, width, height, time) {
      if (disposed) return;
      // Run the exact frame with every draw replaced by an asynchronous compile, under the targets each draw uses.
      const render = renderer.render;
      const pending: Promise<unknown>[] = compiling = [];
      renderer.render = (object, activeCamera) => { pending.push(renderer.compileAsync(object, activeCamera, scene)); };
      try {
        this.render(scene, camera, width, height, time);
        pending.push(carLayer.prepare(scene, camera, Math.round(width), Math.round(height), time));
      } finally { renderer.render = render; compiling = null; }
      await Promise.all(pending);
    },
    render(scene, camera, width, height, time) {
      if (disposed || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;
      resize(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
      renderer.getDrawingBufferSize(drawingBuffer);
      if (drawingBuffer.x !== outputWidth || drawingBuffer.y !== outputHeight || renderer.getPixelRatio() !== 1) {
        renderer.setDrawingBufferSize(outputWidth, outputHeight, 1);
      }
      realSsrOn.value = 0;
      const savedTarget = renderer.getRenderTarget(), savedCubeFace = renderer.getActiveCubeFace();
      const savedMipmapLevel = renderer.getActiveMipmapLevel(), savedAutoClear = renderer.autoClear;
      const savedScissorTest = renderer.getScissorTest(), savedXrEnabled = renderer.xr.enabled;
      const savedClearAlpha = renderer.getClearAlpha();
      renderer.getClearColor(savedClearColor);
      renderer.getViewport(savedViewport);
      renderer.getScissor(savedScissor);
      try {
        renderer.xr.enabled = false;
        renderer.autoClear = false;
        renderer.setScissorTest(false);
        draw(scene, camera, time);
      } finally {
        renderer.setRenderTarget(savedTarget, savedCubeFace, savedMipmapLevel);
        renderer.setViewport(savedViewport);
        renderer.setScissor(savedScissor);
        renderer.setScissorTest(savedScissorTest);
        renderer.setClearColor(savedClearColor, savedClearAlpha);
        renderer.autoClear = savedAutoClear;
        renderer.xr.enabled = savedXrEnabled;
      }
    },
    setMovers(objects) { carLayer.setMovers(objects); },
    resetHistory() { carLayer.resetHistory(); },
    dispose() {
      if (disposed) return;
      disposed = true;
      carLayer.dispose();
      for (const material of materials) material.dispose();
      fullscreen.dispose();
      world.dispose(); worldDepth.dispose(); resolved.dispose(); composed.dispose();
    },
  };
}

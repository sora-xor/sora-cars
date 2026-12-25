import * as THREE from 'three';
import { warmSurfaceDraws } from '../shader-warmup';
import { shutterFraction } from './shutter';
import { nightLens } from './night-lens';
import { chaseCoverage } from './chase-fade';
import { MAX_MOVERS } from '../pixel-art/surfaces';
import type { CarLayer, CarLayerModule, CarLayerOutput } from './car-contract';
import { fallbackCarLayer } from './car-fallback';
import { realFrame, realLight, realLocalProbe } from './frame';
import { windscreenUniforms } from './windscreen';
import { selectPaintings, storyPalette } from './story-ink';
import { projectSunrise } from './sunrise';
import { createHdrDisplay } from './hdr-display';
import { createVolumetricLight, volumeFade, type VolumeLights } from './volumetric';
import { aoReprojection, holdRealAo, realAoMap, realAoUniforms } from './ao';
import { colourTarget, Fullscreen, fullscreenMaterial } from './fullscreen';
import { SceneCensus } from './scene-census';
import { realSsrOn } from './gloss';
import { photoCourse } from './photo-course';
import { realGroundUniforms, roadAggregate, wetDetail } from './road-glsl';
import { realGroundSlope, realSoakedTail, setRealGroundRung, updateRealSoakedTail } from './ground-detail';
import { setParkedRung } from './parked-spots';
import { lateSurface, REAL_LATE_LAYER } from './late';
import { FleetDepth } from './fleet-depth';
import { createFrameTimer } from './frame-timer';
import { createBoxedSignature, createStaticShadowCache, holdBackStaticCasters, isStaticShadowLight, REAL_STATIC_CASTER_LAYER, restoreStaticCasters, staticShadowFrames } from './shadows';
import { realThinWire } from './thin-wires';
import { realOptions } from './options';
import { createScaleController, haltonJitter, QUALITY_LADDER, realQualityRung, rungCost, type QualityRung } from './scale';
import { cubeUvSize, GRAIN_BYTES_PER_UNIT, grainTile, jitterTerms, shadowUnlit, temporalWeights } from './pass-math';
import {
  BLOOM_DOWN_FRAGMENT, composeFragment, outputFragment, OUTPUT_VERTEX, reflectComposeFragment, reflectFragment,
  STRETCH_FRAGMENT, TEMPORAL_FRAGMENT, traceBufferFragment,
} from './pipeline-glsl';

/**
 * The Real picture renders the lit 3D world and inked cars in separate layers at display resolution.
 * Same contract as the cinematic and pixel-art passes; `RaceWorld` calls it while `isRealPicture()` holds.
 */
export interface RealPass {
  /**
   * Prepare the active scene and the pass's own programs without drawing a frame. The world prepares once per course
   * (and new car bodies): the quality ladder starts again at full quality, as it does for a new output size.
   */
  prepare(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, time: number): Promise<void>;
  /**
   * The start of the race's WebGL frame (before the sky, the local probe and the rest of its GPU work): the quality
   * ladder's GPU timer measures from here to the end of `render` (Codex review #4). Without the call it starts in render.
   */
  beginFrame(): void;
  /** Dimensions are physical output pixels. The caller owns camera projection. */
  render(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, time: number): void;
  /** The cars (one group each): drawn as the pixel-art layer, never by the photorealistic world pass. */
  setMovers(objects: readonly THREE.Object3D[]): void;
  /** A course change, seek or camera cut: drop every temporal history (the quality ladder keeps its rung). */
  resetHistory(): void;
  dispose(): void;
}

// CARS' pixel-art layer when it is on the branch (real/car-layer.ts), else PIPELINE's minimal stand-in.
const carModules = import.meta.glob<CarLayerModule>('./car-layer.ts', { eager: true });
const carModule: CarLayerModule = Object.values(carModules)[0] ?? fallbackCarLayer;

/** Live switches: `window.__soraReal.configure('pipeline', {...})`. */
export const pipelineOptions = realOptions('pipeline', {
  /**
   * World resolution as a share of the output (linear, within `maxWorldPixels`); 0 = the dynamic controller (GPU timer,
   * else frame intervals) walking the quality ladder (`QUALITY_LADDER` in scale.ts: world scale, then reflection steps).
   * Players get the ladder; automated browsers (captures, the perf harness: `navigator.webdriver`) a fixed full frame,
   * so their stills never depend on the machine's load (they set 0 to measure the ladder).
   */
  scale: typeof navigator !== 'undefined' && navigator.webdriver ? 1 : 0,
  /** Most world pixels at a fixed scale (the real picture's canvas can be Retina-sized; the world stays ~1080p). */
  maxWorldPixels: 1920 * 1080,
  /** World anti-aliasing: 0 none, 1 spatial edge filter, 2 temporal (jittered world, reprojected, can upscale). */
  aa: 2,
  /** Temporal filter: share of the current frame per frame at rest (rises with motion). */
  feedback: 0.16,
  /** Street exposure in seconds. Zero leaves the temporal reconstruction untouched. */
  shutter: 1 / 210,
  /** Wide-aperture optical response and night exposure. Zero restores the crisp daytime resolve. */
  nightLens: 1,
  /** Screen-space reflections on the wet receivers: strength (0 = off, the materials keep their environment). */
  ssr: 1,
  /** Resolution budgets of the effects, in rows (whatever the output: Retina and 4K canvases keep the same cost): the
   * reflection trace runs at the output / a whole divisor (at least 2) with at most `ssrRows` rows, the bloom chain
   * starts at the output / a whole divisor (at least 2) nearest `bloomRows` rows. */
  ssrRows: 720,
  bloomRows: 540,
  /** Ray steps of the reflection march and its reach in metres. */
  ssrSteps: 28,
  ssrDistance: 90,
  /** Vertical stretch of rough films (multiplies the image-space footprint of each reflection). */
  stretch: 1,
  /** Resolve fine wet asphalt and raindrop rims after the reflection gather. */
  wetDetail: 1,
  /** The gather's roughness at gloss 0 and at gloss 1 (sets each reflection's image-space blur with the hit distance):
   * standing water (gloss near 1) stays nearly a mirror, so ROAD's ripples break it into sharp fragments. m1b: .4, .08. */
  gatherRough: 0.35,
  gatherSharp: 0.04,
  /** How loosely the film's facets tilt across the view, as a share of the lamp images' own spread (lamp-image.ts): the
   * sides of a mirrored car or doorway soften with their distance. 0 keeps them as sharp as standing water's. */
  sideScatter: 1,
  /** Bloom strength (multiplied by LIGHT's mood share x 2); 0 skips the chain. */
  bloom: 0.07,
  /** Weight of the wide glare lobe (the 1/16 .. 1/64 levels) against the core (1/2 .. 1/8). */
  bloomWide: 1.1,
  /** How much of the scenery's broad glare spreads onto the cars. */
  carGlare: 0.54,
  /** Bloom soft knee (scene-linear luminance at which a pixel sends half its light into the glare; 0 = none): the
   * wide lobe carries the lamps, not a veil over the dark street. */
  bloomKnee: 0.5,
  /** 1 draws the car layer every frame; 0 reuses the last one (measurement only). */
  cars: 1,
  /** Tone map: 0 Neutral, 1 ACES filmic, 2 AgX. */
  tone: 1,
  /** Preserve bright colour and use extended display headroom when both race canvases support it. */
  hdr: 1,
  /** Direct light scattered by the haze and ground mist. Zero skips the integration and gather. */
  volumetric: 1,
  /** Multiplier on LIGHT's per-mood exposure (m1b's 1.3 read a stop hot: tan asphalt). */
  exposure: 1,
  /** Scene-linear contrast about mid grey before the tone map (1 = none: deeper blacks, hotter practicals above 1) and
   * saturation about luminance. */
  contrast: 1.035,
  saturation: 0.86,
  /** Strength of the course colour transform and local atmospheric perspective. */
  splitTone: 1,
  /** Rays that miss on screen take the local street probe's light (1) or the scene's sky environment (0). */
  probe: 1,
  /**
   * The local probe (reflections.ts) renders one cube face every this many frames in the real picture (1: every frame,
   * as the other pictures do): a six-face capture then takes 14 frames (.23 s) instead of 7.
   */
  probeEvery: 2,
  /** Shadow maps from the cached shadow-casting lights in an empty render (1), or the old walk of the world for a
   * camera that sees nothing (0; for A/B only). */
  shadowCasters: 1,
  /** A light that gives no light keeps its last shadow map (1) or has it drawn every frame (0; A/B only). */
  skipUnlit: 1,
  /** The late layer draws from a scene of its own objects (1) or walks the whole world on that layer (0; A/B only). */
  lateScene: 1,
  /**
   * Red radiance above which (and 4x its green and blue) a traced car cell counts as a lit lens for lamp ownership.
   * Round 28: out of reach. The lamp image (lamp-image.ts) carries all of a lens's light on the road; handing parts of
   * it to the half-resolution trace cut brown bars and black holes into the columns wherever an indicator or a lens
   * was mirrored.
   */
  lampRadiance: 1e6,
  /** A traced car cell's light (largest channel, hue kept) eases off above `lensKnee` toward `lensCeiling`. */
  lensKnee: 2, lensCeiling: 4,
  /** The trace mirrors the car layer's smooth radiance where it offers one (1) or its finished pixel colour (0). */
  carRadiance: 1,
  /** Debug view: 0 the picture, 1 gloss (HDR alpha), 2 the reflections alone, 3 ray results (green hit, red miss),
   * 4 lamp ownership, 5 the ambient occlusion (white open). */
  debug: 0,
  /** Diffuse return from nearby visible surfaces, packed alongside ambient visibility. */
  bounce: .65,
  /**
   * Round 27: ambient occlusion of the world's sky and ambient light (real/ao.ts; never the sun's or a lamp's): its
   * strength (0 off; the quality ladder drops it first), its reach in metres, intensity, the depth-plane bias per metre
   * of distance, the new estimate's share in the running blend (lower: steadier, slower to settle), and its widest reach
   * in trace texels (half the output's).
   */
  ao: 1, aoRadius: 1.6, aoIntensity: 1.5, aoBias: 0.002, aoBlend: 0.2, aoMaxPixels: 48,
  /**
   * Round 27: film halation, the near glare's light again in the emulsion's red (linear 1, .3, .12) at this share of
   * the core glare's strength: a warm rim about lamps and bright sky edges; 0 = none. Needs bloom. Costs nothing new
   * (the near levels are read once for both).
   */
  halation: 0.64,
  /** Round 27: triangular dither of this many 8-bit steps after the curve (night skies banded in rings); 0 = none. */
  dither: 1,
  /** Fine grain amplitude (display units) and vignette depth. */
  grain: 0.006,
  /** 1: film grain in clumps about 2-3 px across, strongest in the low mid-tones (critique 2 B9); 0: the old per-pixel
   * white noise (A/B). */
  grainClump: 1,
  vignette: 0.15,
  /**
   * The lens's veiling glare: this share of the frame's mean light (its smallest bloom level) added evenly and without
   * colour, which lifts and neutralises the deepest darks as a real lens does (critique 2 B2); 0 = none. Needs bloom.
   * At .05 Tokyo's night p2 rises from 3 to 5-6 sRGB (the target's 9; more lifts the median past it), a day's by 2.6.
   */
  veil: 0.05,
  /**
   * Below this scene-linear luminance (after exposure and the grade, before the tone map) the darks lose their colour
   * toward black, leaving the cars alone. Set to 0 to keep full shadow colour.
   */
  chromaToe: 0.021,
});

const BLOOM_LEVELS = 6;
/** Vertical reflection blur pyramid: H/4, H/16, H/64 of the ½-res trace (streaks up to ~64 trace rows, a wet road's lamp columns). */
const STRETCH_LEVELS = 3;
const SKY_DISTANCE_SHARE = 0.98;

/**
 * Real frame: world (no cars, linear HDR, depth) -> edge filter -> pixel cars -> reflections -> late layer -> bloom ->
 * the one tone map. Targets are allocated once per output size; nothing is allocated per frame.
 */
export function createRealPass(renderer: THREE.WebGLRenderer, race?: VolumeLights & {
  output: HTMLCanvasElement;
  surfaces?: () => import('../period-city/block-surfaces').BlockSurfaces;
  street?: () => Pick<import('../period-city').PeriodCity, 'beginTrees' | 'endTrees'>;
  forest?: import('../forest-mass').ForestMass;
  shadowView?: (active: boolean) => void;
}): RealPass {
  // Drawn only where the GPU renders every layout of the real picture (picture-support.ts; graphics.ts racePicture
  // falls back to pixel or clean elsewhere, so no frame of it is ever black).
  const carLayer: CarLayer = carModule.createCarLayer(renderer);
  const fullscreen = new Fullscreen();
  const display = createHdrDisplay(renderer, race?.output);
  const volume = createVolumetricLight();

  // World: linear HDR, alpha = 1 - gloss, sampleable depth; allocated at the largest world the cap allows (a 4K canvas
  // keeps a ~1080p world target, Codex review #13), drawn in a scaled viewport from its corner.
  const worldDepth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  worldDepth.name = 'SORA real world depth';
  worldDepth.minFilter = worldDepth.magFilter = THREE.NearestFilter;
  const world = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: true, depthTexture: worldDepth, stencilBuffer: false, generateMipmaps: false, samples: 0,
  });
  world.texture.name = 'SORA real world HDR';
  world.texture.colorSpace = THREE.LinearSRGBColorSpace;
  const histories = [colourTarget('SORA real temporal history A'), colourTarget('SORA real temporal history B')];
  const composed = colourTarget('SORA real composed HDR');
  // The trace buffer and, beside it, the world's ambient occlusion (real/ao.ts): two targets, one written each frame,
  // the other read as the occlusion's history and by the world pass.
  const traces = [traceTarget('A'), traceTarget('B')];
  let traceIndex = 0, trace = traces[0]!;
  const reflected = colourTarget('SORA real reflections');
  const stretched = Array.from({ length: STRETCH_LEVELS }, (_, i) => colourTarget(`SORA real reflection stretch ${i + 1}`));
  const lit = colourTarget('SORA real lit HDR', THREE.LinearFilter, true);
  const bloomDown = Array.from({ length: BLOOM_LEVELS }, (_, i) => colourTarget(`SORA real bloom down ${i}`));
  const targets = [world, ...histories, composed, ...traces, reflected, ...stretched, lit, ...bloomDown];

  const worldRect = new THREE.Vector4(1, 1, 1, 1);
  const projection = new THREE.Vector2();
  const outputSize = new THREE.Vector2(1, 1), traceSize = new THREE.Vector2(1, 1);

  const worldSize = new THREE.Vector2(1, 1), jitter = new THREE.Vector2(), pair: [number, number] = [0, 0];
  const currentToWorld = new THREE.Matrix4(), previousViewProjection = new THREE.Matrix4(), viewProjection = new THREE.Matrix4();
  const tapWeights = new THREE.Matrix3();
  const temporal = fullscreenMaterial('SORA real temporal resolve', TEMPORAL_FRAGMENT, {
    worldColor: { value: world.texture }, worldDepth: { value: worldDepth }, history: { value: null }, worldRect: { value: worldRect },
    worldSize: { value: worldSize }, outputSize: { value: null }, jitter: { value: jitter }, currentToWorld: { value: currentToWorld },
    tapWeights: { value: tapWeights }, previousViewProjection: { value: previousViewProjection }, historyValid: { value: 0 }, feedback: { value: 0.1 },
  });
  let historyIndex = 0, historyValid = false;
  const savedProjection = new THREE.Matrix4(), savedProjectionInverse = new THREE.Matrix4();
  // World depth is read where the (possibly jittered) world colour shows each output pixel.
  const depthJitter = new THREE.Vector2();
  const clipToPrevious = new THREE.Matrix4();
  const reducedMotion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  let lastPoseTime = NaN, airFade = 1;
  const composeUniforms: Record<string, THREE.IUniform> = {
    clipToPrevious: { value: clipToPrevious }, shutter: { value: 0 }, outputPixels: { value: outputSize },
    resolved: { value: null }, worldColor: { value: world.texture }, edgeFilter: { value: 1 }, fromWorld: { value: 1 },
    worldDepth: { value: worldDepth }, worldRect: { value: worldRect }, projection: { value: projection }, depthJitter: { value: depthJitter },
  };
  const compose = fullscreenMaterial('SORA real compose', composeFragment(carModule.CAR_LAYER_GLSL), composeUniforms);
  const traceUniforms: Record<string, THREE.IUniform> = {
    ...volume.trace,
    composed: { value: composed.texture }, worldDepth: { value: worldDepth }, worldRect: { value: worldRect },
    projection: { value: projection }, outputSize: { value: outputSize }, traceSize: { value: traceSize }, depthJitter: { value: depthJitter },
    carRadianceOn: { value: 1 },
    aoSource: { value: world.texture },
    aoHistory: { value: traces[1]!.textures[1] }, aoToHistory: { value: new THREE.Matrix4() }, aoState: { value: new THREE.Vector4() },
    aoProjection: { value: new THREE.Vector4(1, 1, 0, 0) }, aoParams: { value: new THREE.Vector4() }, aoMaxPixels: { value: 40 },
  };
  const traceBuild = fullscreenMaterial('SORA real trace buffer', traceBufferFragment(carModule.CAR_LAYER_GLSL), traceUniforms);

  const rayProjection = new THREE.Matrix4(), rayInverseProjection = new THREE.Matrix4(), rayCameraWorld = new THREE.Matrix4();
  const envRotation = new THREE.Matrix3(), skyFallback = new THREE.Color(0.01, 0.012, 0.018);
  const reflectUniforms: Record<string, THREE.IUniform> = {
    traceBuffer: { value: trace.texture }, composed: { value: composed.texture }, envMap: { value: null },
    worldDepth: { value: worldDepth }, worldRect: { value: worldRect }, depthJitter: { value: depthJitter }, projection: { value: projection },
    traceSize: { value: traceSize }, rayProjection: { value: rayProjection }, rayInverseProjection: { value: rayInverseProjection },
    rayCameraWorld: { value: rayCameraWorld }, envRotation: { value: envRotation }, envIntensity: { value: 1 },
    hasEnv: { value: 0 }, skyFallback: { value: skyFallback }, maxDistance: { value: 90 }, steps: { value: 28 },
    skyDistance: { value: 1e9 }, cubeUvSize: { value: cubeUvSize(256, new THREE.Vector3()) },
    probePosition: { value: new THREE.Vector3() }, probeRadius: { value: 0 }, lampRadiance: { value: 0.6 }, carCeiling: { value: new THREE.Vector2(2, 4) },
    dryScatter: photoCourse,
  };
  let slopeVersion = -1;
  const reflect = fullscreenMaterial('SORA real reflections', reflectFragment(realGroundSlope().glsl), reflectUniforms);
  const sideScatter = { value: 1 }, traceFocal = { value: 1 };
  const stretch = fullscreenMaterial('SORA real reflection stretch', STRETCH_FRAGMENT, {
    source: { value: null }, sourceTexel: { value: new THREE.Vector2() }, across: { value: 1 }, firstLevel: { value: 1 },
    composed: { value: composed.texture }, traceBuffer: { value: trace.texture }, rayCameraWorld: { value: rayCameraWorld },
    rayInverseProjection: { value: rayInverseProjection }, focalPx: traceFocal, sideScatter,
  });
  const reflectComposeUniforms: Record<string, THREE.IUniform> = {
    ...volume.compose,
    ...realGroundUniforms, roadAggregate, wetDetail, displaySize: { value: outputSize },
    rayInverseProjection: { value: rayInverseProjection }, rayCameraWorld: { value: rayCameraWorld },
    composed: { value: composed.texture }, worldDepth: { value: worldDepth }, worldRect: { value: worldRect },
    projection: { value: projection }, depthJitter: { value: depthJitter }, reflections: { value: 1 }, stretch: { value: 1 }, traceSize: { value: traceSize },
    focalPx: traceFocal, sideScatter, gatherRoughness: { value: new THREE.Vector2(0.35, 0.04) }, maxDistance: { value: 90 }, debugView: { value: 0 },
    volumeMap: { value: trace.textures[2] },
    airMap: { value: trace.textures[1] }, aoDebugScale: { value: 1 }, soakedTail: realSoakedTail,
    level0: { value: reflected.texture },
    ...Object.fromEntries(stretched.map((target, i) => [`level${i + 1}`, { value: target.texture }])),
  };
  const reflectCompose = fullscreenMaterial('SORA real reflection composite', reflectComposeFragment(carModule.CAR_LAYER_GLSL, STRETCH_LEVELS), reflectComposeUniforms);
  // Writes the combined world/car depth for the late layer's depth test (GL writes depth only with the test on).
  reflectCompose.depthTest = true; reflectCompose.depthWrite = true; reflectCompose.depthFunc = THREE.AlwaysDepth;
  const bloomDownMaterial = fullscreenMaterial('SORA real bloom down', BLOOM_DOWN_FRAGMENT, {
    source: { value: null }, sourceTexel: { value: new THREE.Vector2() }, karis: { value: 1 }, knee: { value: 0 },
  });
  const exposure = new THREE.Vector3(1, 1, 1);
  const optics = new THREE.Vector4();
  const cockpitLens = new THREE.Vector3();
  // Film grain's tile (pass-math grainTile), fetched texel for texel at a new offset each frame.
  const GRAIN_TILE = 256;
  const grainTexture = new THREE.DataTexture(grainTile(GRAIN_TILE, 0.8), GRAIN_TILE, GRAIN_TILE, THREE.RGBAFormat, THREE.UnsignedByteType);
  grainTexture.magFilter = grainTexture.minFilter = THREE.NearestFilter;
  grainTexture.generateMipmaps = false;
  grainTexture.needsUpdate = true;
  const grainOffset = new THREE.Vector2();
  const chaseFade = new Float32Array(MAX_MOVERS);
  const palette = storyPalette(), morningSun = new THREE.Vector4(), paintings = new THREE.Vector3();
  const windscreen = windscreenUniforms();
  const outputUniforms: Record<string, THREE.IUniform> = {
    ...windscreen.uniforms,
    displayPeak: { value: 0 },
    chasePartial: { value: false }, chaseFade: { value: chaseFade },
    hdr: { value: lit.texture }, bloomCore: { value: 0 }, bloomWide: { value: 0 }, carGlare: { value: 0 },
    splitTone: { value: 0 }, storyNight: { value: 0 }, nightLens: { value: optics }, cockpitLens: { value: cockpitLens },
    storyColours: { value: palette }, paintings: { value: paintings },
    morningSun: { value: morningSun },
    worldDepth: { value: worldDepth }, worldRect: { value: worldRect }, projection: { value: projection }, depthJitter: { value: depthJitter },
    ...Object.fromEntries(bloomDown.map((target, i) => [`bloom${i}`, { value: target.texture }])),
    exposure: { value: exposure }, contrast: { value: 1 }, saturation: { value: 1 }, tone: { value: 1 }, grain: { value: 0 }, grainClump: { value: 0 }, grainTexture: { value: grainTexture }, grainOffset: { value: grainOffset }, grainUnit: { value: 255 / GRAIN_BYTES_PER_UNIT }, vignette: { value: 0 }, veil: { value: 0 }, chromaToe: { value: 0 }, frame: { value: 0 },
    halation: { value: 0 }, dither: { value: 0 },
    resolution: { value: outputSize }, toneMappingExposure: { value: 1 },
  };
  const output = fullscreenMaterial('SORA real output', outputFragment(carModule.CAR_LAYER_GLSL), outputUniforms);
  output.vertexShader = OUTPUT_VERTEX;
  const materials = [temporal, compose, traceBuild, reflect, stretch, reflectCompose, bloomDownMaterial, output];
  // The car layer's uniforms exist before the programs compile (three lists a material's uniforms when it gets its
  // program), bound to an empty layer until the first real car frame.
  const noCars = { color: null, depth: null, radiance: null, cell: 1, cellsWide: 1, cellsHigh: 1, width: 1, height: 1,
    outputHeight: 1, projection: new THREE.Vector2(1, 1) } as unknown as CarLayerOutput;
  for (const uniforms of [composeUniforms, traceUniforms, reflectComposeUniforms, outputUniforms]) carModule.bindCarLayer(uniforms, noCars);

  const drawingBuffer = new THREE.Vector2();
  const savedViewport = new THREE.Vector4(), savedScissor = new THREE.Vector4();
  /**
   * An offscreen caller's effective viewport and scissor (review 3 #18): three applies a bound target's own viewport,
   * scissor and scissor test, so a setViewport / setScissor / setScissorTest the caller made after binding its target
   * would not survive the pass's final rebind. Saved only for a bound target (the race draws to the canvas).
   */
  const offscreen = { viewport: new THREE.Vector4(), scissor: new THREE.Vector4(), scissorTest: false, scissorKnown: false };
  const restored = new THREE.Vector4();
  function saveOffscreen(target: THREE.WebGLRenderTarget) {
    renderer.getCurrentViewport(offscreen.viewport);
    // three keeps no getter for the effective scissor: the context's (a state query, no GPU wait); none while lost.
    const gl = renderer.getContext();
    const box = gl.getParameter(gl.SCISSOR_BOX) as Int32Array | null;
    offscreen.scissorKnown = box !== null && box.length === 4;
    if (offscreen.scissorKnown) { offscreen.scissor.fromArray(box!); offscreen.scissorTest = gl.isEnabled(gl.SCISSOR_TEST); }
    else { offscreen.scissor.copy(target.scissor); offscreen.scissorTest = target.scissorTest; }
  }
  /** After the rebind: the caller's overrides, in its target's pixels (independent of the canvas's pixel ratio). */
  function restoreOffscreen(target: THREE.WebGLRenderTarget) {
    const ratio = renderer.getPixelRatio();
    if (!offscreen.viewport.equals(target.viewport)) renderer.setViewport(restored.copy(offscreen.viewport).divideScalar(ratio));
    if (!offscreen.scissorKnown) return;
    if (!offscreen.scissor.equals(target.scissor)) renderer.setScissor(restored.copy(offscreen.scissor).divideScalar(ratio));
    if (offscreen.scissorTest !== target.scissorTest) renderer.setScissorTest(offscreen.scissorTest);
  }
  const savedClearColor = new THREE.Color();
  const euler = new THREE.Euler(), rotation = new THREE.Matrix4();
  // Dynamic resolution: one TIME_ELAPSED query per frame where the browser has the timer (never Safari), read a few
  // frames later (frame-timer.ts); frame intervals otherwise. Only while `pipeline.scale` is 0. The query `beginFrame`
  // opens is closed by `render` (or dropped by the next beginFrame if render never came).
  const frameTimer = createFrameTimer(renderer);
  const controller = createScaleController({ steps: QUALITY_LADDER.map(rung => rung.scale), costs: QUALITY_LADDER.map(rung => rungCost(rung)) });
  let lastFrameAt = -1, rung: QualityRung = QUALITY_LADDER[0]!;
  /** This frame's world scale (and quality rung): the option within the ~1080p world cap, or the controller's rung. */
  function updateScale(): number {
    const cap = worldCap(outputWidth, outputHeight);
    if (pipelineOptions.scale > 0) {
      lastFrameAt = -1; rung = QUALITY_LADDER[0]!; setRealGroundRung(rung); setParkedRung(rung); realQualityRung.current = rung;
      return THREE.MathUtils.clamp(Math.min(pipelineOptions.scale, cap), 0.25, 1);
    }
    const now = performance.now();
    const fresh = frameTimer.poll(), timed = frameTimer.available;
    // With a GPU timer each finished measurement counts once; without one (or while the context is lost), every frame
    // interval.
    if (timed ? fresh !== null : lastFrameAt >= 0) {
      controller.update(lastFrameAt >= 0 ? now - lastFrameAt : 0, timed ? fresh : null);
      rung = QUALITY_LADDER[controller.index]!; setRealGroundRung(rung); setParkedRung(rung); realQualityRung.current = rung;
    }
    lastFrameAt = now;
    return THREE.MathUtils.clamp(rung.scale * cap, 0.25, 1);
  }
  /**
   * A new scene preparation (a course, new car bodies) or output size: the ladder starts again at full quality, and no
   * frame time from before counts, the open and queued GPU queries included (review 3 #17: a lighter route inherited
   * the last rung, half resolution without reflections, and needed 12 s to climb back). Neither fires per frame: the
   * world prepares once per course and fleet, and `resize` returns early at the same size. A cut keeps the rung.
   */
  function restartScale() {
    controller.reset(); rung = QUALITY_LADDER[0]!; setRealGroundRung(rung); setParkedRung(rung); realQualityRung.current = rung;
    lastFrameAt = -1; frameTimer.discard();
  }

  let outputWidth = 0, outputHeight = 0, frame = 0, disposed = false, compiling = false;
  let primeFronts = false;
  // Round 27 ambient occlusion: the frame the current estimate was made in (its view projection) and whether it holds.
  let aoValid = false;
  const aoViewProjection = new THREE.Matrix4();
  const releaseAo = holdRealAo();
  const aoUniform = realAoUniforms.soraRealAo.value, aoReproject = realAoUniforms.soraRealAoReproject.value;
  /** The GL texture behind a render target's texture (three's own handle; null before its first use). */
  const glTexture = (texture: THREE.Texture) => (renderer.properties?.get(texture) as { __webglTexture?: WebGLTexture } | undefined)?.__webglTexture ?? null;
  let carOutput: CarLayerOutput | null = null;

  let traceDivisor = 2, bloomDivisor = 2;
  /** The world's largest linear share of the output: `maxWorldPixels`, never under a quarter (`updateScale`'s floor). */
  function worldCap(width: number, height: number): number {
    return Math.min(1, Math.sqrt(Math.max(1, pipelineOptions.maxWorldPixels) / Math.max(1, width * height)));
  }
  let maxScale = 1;
  /** Sizes the targets for an output; true when the output size changed (the quality ladder then starts again). */
  function resize(width: number, height: number): boolean {
    // The effects' divisors of the output (2..8, from the output height and the row budgets).
    const traceBy = THREE.MathUtils.clamp(Math.ceil(height / Math.max(1, pipelineOptions.ssrRows)), 2, 8);
    const bloomBy = THREE.MathUtils.clamp(Math.round(height / Math.max(1, pipelineOptions.bloomRows)), 2, 8);
    const largest = THREE.MathUtils.clamp(worldCap(width, height), 0.25, 1);
    const resized = width !== outputWidth || height !== outputHeight;
    if (!resized && traceBy === traceDivisor && bloomBy === bloomDivisor && largest === maxScale) return false;
    if (resized) restartScale();
    traceDivisor = traceBy; bloomDivisor = bloomBy; maxScale = largest;
    outputWidth = width; outputHeight = height;
    world.setSize(Math.max(1, Math.round(width * maxScale)), Math.max(1, Math.round(height * maxScale)));
    composed.setSize(width, height);
    lit.setSize(width, height);
    // The temporal histories exist at output size only while temporal anti-aliasing runs (draw sizes them).
    for (const target of histories) if (target.width > 1) target.setSize(width, height);
    historyValid = false;
    const traceWidth = Math.max(1, Math.ceil(width / traceDivisor)), traceHeight = Math.max(1, Math.ceil(height / traceDivisor));
    for (const target of traces) target.setSize(traceWidth, traceHeight);
    aoValid = false;
    reflected.setSize(traceWidth, traceHeight);
    stretched.forEach((target, i) => target.setSize(traceWidth, Math.max(1, Math.ceil(traceHeight / 4 ** (i + 1)))));
    bloomDown.forEach((target, i) => target.setSize(Math.max(1, Math.ceil(width / bloomDivisor / 2 ** i)), Math.max(1, Math.ceil(height / bloomDivisor / 2 ** i))));
    outputSize.set(width, height);
    traceSize.set(traceWidth, traceHeight);
    return resized;
  }
  temporal.uniforms.outputSize!.value = outputSize;

  // The cars must cast into the world: three draws shadow maps only inside a top-level render (its light state exists
  // only there), so a render through a camera that sees nothing (a 1 x 1 frustum 10,000 km ahead, the main camera's
  // layers) updates them with the cars visible; the world pass and the car layer then reuse them. That render is of an
  // EMPTY scene, its shadow-map call handed the world's scene and its shadow-casting lights (found by a traversal once
  // a scene, checked for visibility and layers each frame): walking the whole world for a camera that sees nothing cost
  // 0.8 ms of CPU a frame in the moving replay (output/r26/perf/pipe-cpu-h.txt), the shadow maps themselves 0.9.
  const shadowTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false });
  const shadowCamera = new THREE.OrthographicCamera(-1e-3, 1e-3, 1e-3, -1e-3, 1e7, 1e7 + 1);
  shadowCamera.matrixWorldAutoUpdate = false;
  const shadowScene = new THREE.Scene();
  shadowScene.matrixWorldAutoUpdate = false;
  // The casting lights, static casters and late objects, found a share of the scene at a time (scene-census.ts; review
  // 2 #11: no whole-scene walk on a timer). `censusNow`: walk it whole on the next frame.
  const census = new SceneCensus(1 << REAL_LATE_LAYER);
  let censusNow = false;
  const casters: THREE.Light[] = [];
  // Static lights (shadows.ts): their static casters (REAL_STATIC_CASTER_LAYER) are drawn into a cached map only when
  // their shadow frame or the static casters shown change (or their owner asks); every frame their own map takes the
  // moving casters (the static ones held back) and the cached depth is merged into it. Other lights: everything.
  const staticView = new THREE.OrthographicCamera(-1e-3, 1e-3, 1e-3, -1e-3, 1e7, 1e7 + 1);
  staticView.matrixWorldAutoUpdate = false;
  staticView.layers.set(REAL_STATIC_CASTER_LAYER);
  const staticFrames = staticShadowFrames(), staticCache = createStaticShadowCache(renderer), boxedSignature = createBoxedSignature();
  const staticLights: THREE.Light[] = [], staticDue: THREE.Light[] = [], moving: THREE.Light[] = [];
  const staticCasting: boolean[] = [];
  let fleetDepth: FleetDepth | undefined;
  let staticLightsSeen = 0;
  function shadowLights(scene: THREE.Scene, mask: number): THREE.Light[] {
    // A light (or static caster) added later is found within about a second and a half by the census (the world adds no
    // light after it loads: the key light alone casts).
    casters.length = 0;
    for (const light of census.lights) {
      if (!light.castShadow || (light.layers.mask & mask) === 0) continue;
      // A light that gives no light (Tokyo's overcast night key) shades nothing: its map is left as it is (critique 2
      // F1; castShadow stays, so no program changes). Once it exists: a receiver must never sample a missing map.
      if (pipelineOptions.skipUnlit > 0 && shadowUnlit(light)) continue;
      let shown: THREE.Object3D | null = light;
      while (shown && shown !== scene && shown.visible) shown = shown.parent;
      if (shown === scene && scene.visible) casters.push(light);
    }
    return casters;
  }
  // Three's own shadow-map draw while the pass's replacement runs, and the scene it draws (set around one render).
  let shadowDraw: THREE.WebGLShadowMap['render'] | null = null, shadowDrawScene: THREE.Scene | null = null, shadowWanted = false;
  const drawStaticDue = (due: THREE.Light[]) => { renderer.shadowMap.needsUpdate = shadowWanted; shadowDraw!.call(renderer.shadowMap, due, shadowDrawScene!, staticView); };
  /** Replaces three's shadow-map draw inside the shadow render: cached static maps, moving casters, static lights' own maps. */
  function drawShadowMaps(this: THREE.WebGLShadowMap, _lights: THREE.Light[], _scene: THREE.Object3D, shadowView: THREE.Camera) {
    const draw = shadowDraw!, scene = shadowDrawScene!;
    shadowWanted = this.needsUpdate;
    staticCache.drawStatic(staticDue, drawStaticDue);
    this.needsUpdate = shadowWanted;
    if (moving.length > 0) draw.call(this, moving, scene, shadowView);
    if (staticLights.length === 0) return;
    // The static lights' own maps: the moving casters alone (the static ones held back), every frame. Only what is
    // still on the static layer is held back: the census finds the list again within a walk, and a caster taken off the
    // layer (LIGHT's stillPlants off) has already left the cached map (review 3 #15: its shadow vanished meanwhile).
    // Sixth pass: only those the cached map can hold (shadows.ts BoxedSignature `held`: within reach of the box, and any
    // never culled); three culls the others there.
    const staticCasters = boxedSignature.held;
    for (const light of staticLights) (light as THREE.DirectionalLight).shadow.needsUpdate = true;
    const drawMovers = () => {
      holdBackStaticCasters(staticCasters, staticCasting);
      this.needsUpdate = shadowWanted;
      try { draw.call(this, staticLights, scene, shadowView); } finally { restoreStaticCasters(staticCasters, staticCasting); }
    };
    staticCache.drawMoving(staticLights, () => {
      if (fleetDepth) fleetDepth.draw(scene, shadowView, drawMovers);
      else drawMovers();
    });
  }
  function renderShadows(scene: THREE.Scene, camera: THREE.Camera): boolean {
    const shadows = renderer.shadowMap;
    if (!shadows.enabled || !(shadows.autoUpdate || shadows.needsUpdate)) return false;
    if (!compiling) {
      shadowCamera.layers.mask = camera.layers.mask;
      shadowCamera.matrixWorld.copy(camera.matrixWorld);
      shadowCamera.matrixWorldInverse.copy(camera.matrixWorldInverse);
      renderer.setRenderTarget(shadowTarget);
      const lights = shadowLights(scene, camera.layers.mask);
      staticLights.length = 0; staticDue.length = 0; moving.length = 0;
      for (const light of lights) (isStaticShadowLight(light) ? staticLights : moving).push(light);
      // A light newly marked static: find the static casters on the next frame, not within a walk.
      if (staticLights.length > staticLightsSeen) { staticLightsSeen = staticLights.length; censusNow = true; }
      if (pipelineOptions.shadowCasters <= 0) {
        // The A/B walk: three draws every light whole (a static light too, uncached).
        for (const light of staticLights) (light as THREE.DirectionalLight).shadow.needsUpdate = true;
        renderer.render(scene, shadowCamera); return true;
      }
      if (lights.length === 0) return true;
      if (staticLights.length > 0) {
        // Round 27: only what reaches the light's box (createBoxedSignature; one static light: LIGHT's key).
        for (const light of staticLights) {
          const signature = boxedSignature(census.staticCasters, scene, light);
          if (staticFrames.due(light, signature, staticCache.has(light))) {
            // Sixth pass: drawn this frame, so every static caster is judged first: the held list and the signature
            // then hold what the cached map will (a frame between reads only the held ones).
            if (!boxedSignature.settled) staticFrames.due(light, boxedSignature.settle(census.staticCasters, scene, light));
            staticDue.push(light);
          }
        }
      }
      staticView.matrixWorld.copy(camera.matrixWorld);
      staticView.matrixWorldInverse.copy(camera.matrixWorldInverse);
      // A static refresh at the villa can submit the whole garden even
      // when only the last rows reach the sun's box. Keep the original
      // planting for the cache signature above. Three uploads instances
      // once per render, so all shadow draws here must share one lens.
      const sun = staticDue.length === 1 && lights.length === 1 ? staticDue[0] as THREE.DirectionalLight : undefined;
      const street = sun?.isDirectionalLight && sun.shadow.map ? race?.street?.() : undefined;
      shadowDraw = shadows.render; shadowDrawScene = scene;
      shadows.render = drawShadowMaps;
      try {
        if (street && sun) {
          sun.shadow.updateMatrices(sun);
          street.beginTrees(sun.shadow.camera);
        }
        renderer.render(shadowScene, shadowCamera);
      } finally {
        shadows.render = shadowDraw; shadowDraw = null; shadowDrawScene = null;
        street?.endTrees();
      }
      // Then their cached static depth, merged where it is nearer.
      if (staticLights.length > 0) staticCache.merge(staticLights);
    }
    return true;
  }

  /**
   * Keeps the reflection program in step with ROAD's ground slope, and binds the misses' light: the local street probe
   * when `pipeline.probe` is on and it is ready, else the scene's environment (sizes are uniforms: no recompile).
   */
  function updateReflectProgram(scene: THREE.Scene) {
    const slope = realGroundSlope();
    if (slope.version !== slopeVersion) {
      slopeVersion = slope.version;
      reflect.dispose();
      const fresh = fullscreenMaterial('SORA real reflections', reflectFragment(slope.glsl), reflectUniforms);
      reflect.fragmentShader = fresh.fragmentShader; reflect.needsUpdate = true;
      fresh.dispose();
      for (const [name, uniform] of Object.entries(slope.uniforms)) reflectUniforms[name] = uniform;
    }
    const probe = pipelineOptions.probe > 0 ? realLocalProbe() : null;
    const env = probe ? probe.texture : scene.environment as THREE.Texture | null;
    const height = env !== null && env.mapping === THREE.CubeUVReflectionMapping ? (env.image as { height?: number } | null)?.height ?? 0 : 0;
    reflectUniforms.hasEnv!.value = height > 0 ? 1 : 0;
    reflectUniforms.envMap!.value = height > 0 ? env : null;
    if (height > 0) cubeUvSize(height, reflectUniforms.cubeUvSize!.value as THREE.Vector3);
    reflectUniforms.probeRadius!.value = probe && height > 0 ? probe.radius : 0;
    if (probe) (reflectUniforms.probePosition!.value as THREE.Vector3).copy(probe.position);
    // The probe holds world directions at captured radiance; the scene's environment turns and scales with the scene.
    reflectUniforms.envIntensity!.value = probe ? 1 : scene.environmentIntensity;
    if (probe) envRotation.identity();
    else { euler.copy(scene.environmentRotation); envRotation.setFromMatrix4(rotation.makeRotationFromEuler(euler)).transpose(); }
  }

  /** The vertical-only reflection pyramid. */
  function drawStretch() {
    let source = reflected;
    for (const target of stretched) {
      stretch.uniforms.source!.value = source.texture;
      stretch.uniforms.firstLevel!.value = source === reflected ? 1 : 0;
      (stretch.uniforms.sourceTexel!.value as THREE.Vector2).set(1 / source.width, 1 / source.height);
      fullscreen.draw(renderer, stretch, target);
      source = target;
    }
  }

  /**
   * Glare: a threshold-free down chain (13 taps, Karis average and the soft knee on the first level), no up passes; the
   * output samples every level (bicubic on the small ones). Sets the core and wide lobe strengths.
   */
  function drawBloom(strength: number) {
    let source: THREE.WebGLRenderTarget = lit;
    for (let i = 0; i < bloomDown.length; i++) {
      const target = bloomDown[i]!;
      bloomDownMaterial.uniforms.source!.value = source.texture;
      // The first level may skip more than one octave (bloomRows): its taps spread to cover the whole footprint.
      const spread = i === 0 ? bloomDivisor / 2 : 1;
      (bloomDownMaterial.uniforms.sourceTexel!.value as THREE.Vector2).set(spread / source.width, spread / source.height);
      bloomDownMaterial.uniforms.karis!.value = i === 0 ? 1 : 0;
      bloomDownMaterial.uniforms.knee!.value = Math.max(0, pipelineOptions.bloomKnee);
      fullscreen.draw(renderer, bloomDownMaterial, target);
      source = target;
    }
    const wide = Math.max(0, pipelineOptions.bloomWide), sum = 3 + 3 * wide;
    output.uniforms.bloomCore!.value = strength / sum;
    output.uniforms.bloomWide!.value = strength * wide / sum;
  }

  let movers: readonly THREE.Object3D[] = [];
  /**
   * The objects a render of `scene` through `camera` can draw, as something three's compile walks (its `traverse`; no
   * lights of its own, so they come from the scene): every mesh, points, line or sprite on the camera's layers, hidden
   * ones too (they may show later), outside the cars.
   */
  function drawnBy(scene: THREE.Scene, camera: THREE.Camera): THREE.Object3D {
    const drawn: THREE.Object3D[] = [], skip = new Set(movers);
    const visit = (object: THREE.Object3D) => {
      if (skip.has(object)) return;
      const kind = object as THREE.Mesh & { isPoints?: boolean; isLine?: boolean; isSprite?: boolean };
      if ((kind.isMesh || kind.isPoints || kind.isLine || kind.isSprite) && object.layers.test(camera.layers)) drawn.push(object);
      for (const child of object.children) visit(child);
    };
    visit(scene);
    return { traverse: (callback: (object: THREE.Object3D) => void) => drawn.forEach(callback), traverseVisible: () => {} } as unknown as THREE.Object3D;
  }

  /**
   * The late layer's own scene (critique 2 F2, as the car layer's `ownScene`): the outermost objects on the layer, held
   * without re-parenting at the world pass's matrices, so a draw walks a handful of objects, not the whole city. It
   * has no lights: a render on the late layer alone never found any (no light is on that layer), and fog and the
   * environment are the scene's, so every program and draw is the one the whole scene's render made.
   */
  const lateScene = new THREE.Scene();
  lateScene.matrixWorldAutoUpdate = false;
  let lateChildren = -1;
  /** True when `object` hangs in `scene` with itself and every ancestor visible (three's own walk would reach it). */
  function shownIn(object: THREE.Object3D, scene: THREE.Scene): boolean {
    for (let o: THREE.Object3D | null = object; o; o = o.parent) {
      if (!o.visible) return false;
      if (o === scene) return true;
    }
    return false;
  }
  function drawLate(scene: THREE.Scene, camera: THREE.Camera) {
    // The census's (found again within a walk), and the whole scene walked at once when it gains or loses a child (every
    // late object hangs there).
    if (lateChildren !== scene.children.length) { lateChildren = scene.children.length; census.full(scene); }
    const lateRoots = census.lateRoots;
    if (lateRoots.length === 0) return;
    // Preparation renders the whole scene, as before (its warm-up compiles what the frame draws).
    const own = !compiling && pipelineOptions.lateScene > 0 && !lateRoots.includes(scene);
    if (own) {
      for (const object of lateRoots) if (shownIn(object, scene)) lateScene.children.push(object);
      if (lateScene.children.length === 0) return;
      lateScene.fog = scene.fog; lateScene.environment = scene.environment;
      lateScene.environmentIntensity = scene.environmentIntensity; lateScene.environmentRotation.copy(scene.environmentRotation);
    }
    const target = own ? lateScene : scene;
    const mask = camera.layers.mask, background = scene.background;
    camera.layers.set(REAL_LATE_LAYER);
    scene.background = null;
    try {
      renderer.setRenderTarget(lit);
      lateSurface.image.value = composed.texture;
      lateSurface.active.value = true;
      renderer.render(target, camera);
    } finally {
      lateSurface.active.value = false;
      lateSurface.image.value = null;
      camera.layers.mask = mask; scene.background = background;
      lateScene.children.length = 0; lateScene.fog = null; lateScene.environment = null;
    }
  }

  function draw(scene: THREE.Scene, camera: THREE.Camera, time: number) {
    camera.updateMatrixWorld();
    // Whole on a reset too (world.ts: a course start or seek; scene-census.ts `wholeWanted`).
    if (compiling || censusNow || census.wholeWanted) { census.full(scene); censusNow = false; } else census.step(scene);
    const sceneScale = compiling ? maxScale : Math.min(maxScale, updateScale());
    const worldWidth = Math.min(world.width, Math.max(1, Math.round(outputWidth * sceneScale)));
    const worldHeight = Math.min(world.height, Math.max(1, Math.round(outputHeight * sceneScale)));
    // Output uv -> world target uv, and the target's texel (the target is the largest world, not the output).
    worldRect.set(worldWidth / world.width, worldHeight / world.height, 1 / world.width, 1 / world.height);
    world.viewport.set(0, 0, worldWidth, worldHeight);
    world.scissor.set(0, 0, worldWidth, worldHeight);
    world.scissorTest = worldWidth < world.width || worldHeight < world.height;
    worldSize.set(worldWidth, worldHeight);
    realThinWire.height.value = worldHeight;
    projection.set(camera.projectionMatrix.elements[10]!, camera.projectionMatrix.elements[14]!);
    // Preparation compiles every program, whatever the options and rung.
    const ssr = compiling || (pipelineOptions.ssr > 0 && rung.ssrSteps > 0);
    const aoOn = compiling || (pipelineOptions.ao > 0 && rung.ao);
    if (!aoOn) aoValid = false;
    const temporalOn = pipelineOptions.aa >= 2 && !compiling;
    if (!temporalOn) historyValid = false;
    if (temporalOn) jitter.fromArray(haltonJitter(frame, 8, pair)); else jitter.set(0, 0);
    depthJitter.set(jitter.x / world.width, jitter.y / world.height);
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    currentToWorld.copy(viewProjection).invert();

    // 1. Shadows with the cars, then the world without them (shadow maps reused, never re-rendered).
    const shadows = renderer.shadowMap, shadowAuto = shadows.autoUpdate, shadowNeeds = shadows.needsUpdate;
    race?.shadowView?.(true);
    try {
      if (renderShadows(scene, camera)) { shadows.autoUpdate = false; shadows.needsUpdate = false; }
    } finally { race?.shadowView?.(false); }
    try {
      const restoreCars = carLayer.hideForWorld(ssr ? 1 : 0);
      savedProjection.copy(camera.projectionMatrix); savedProjectionInverse.copy(camera.projectionMatrixInverse);
      if (temporalOn) {
        // Sub-pixel jitter of the world only: texel k then holds the scene at k + .5 - jitter (world pixels).
        const [jx, jy] = jitterTerms(jitter.x, jitter.y, worldWidth, worldHeight, pair);
        camera.projectionMatrix.elements[8]! -= jx;
        camera.projectionMatrix.elements[9]! -= jy;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }
      try {
        renderer.setRenderTarget(world);
        if (primeFronts && !compiling) {
          primeFronts = false;
          const fronts: THREE.Object3D[] = [];
          scene.traverse(node => { if (node.userData.warmSurface) fronts.push(node); });
          warmSurfaceDraws(renderer, scene, camera, fronts);
        }
        renderer.setClearColor(0x000000, 1);
        renderer.clear(true, true, false);
        // The decorated materials hand their environment specular to the reflections in this pass only (reflection
        // probes and other renders keep it).
        realSsrOn.value = ssr ? 1 : 0;
        // The occlusion the last frame estimated, reprojected into this view (the world pass only).
        const aoStrength = aoOn && aoValid ? THREE.MathUtils.clamp(pipelineOptions.ao, 0, 1) : 0;
        realAoMap.sourceTexture = aoStrength > 0 ? glTexture(trace.textures[1]!) : null;
        aoUniform.set(realAoMap.sourceTexture ? aoStrength : 0, THREE.MathUtils.clamp(pipelineOptions.bounce, 0, 1), 1 / trace.width, 1 / trace.height);
        aoReprojection(aoViewProjection, camera.matrixWorld, aoReproject);
        race?.surfaces?.().begin(scene,camera);
        if (!compiling) race?.forest?.beginView(scene, camera);
        if (!compiling) race?.street?.().beginTrees(camera);
        renderer.render(scene, camera);
      } finally {
        if (!compiling) race?.forest?.endView();
        if (!compiling) race?.street?.().endTrees();
        race?.surfaces?.().end(scene);
        realSsrOn.value = 0;
        // Off for every other render, and no GL handle left behind that this pass may delete.
        aoUniform.x = 0; realAoMap.sourceTexture = null;
        restoreCars();
        camera.projectionMatrix.copy(savedProjection); camera.projectionMatrixInverse.copy(savedProjectionInverse);
      }
      // 2. The pixel-art cars, unjittered, at their art grid.
      // (Preparation compiles the layer through its own prepare: its live draw would run under the compile hook.)
      if (!compiling && (pipelineOptions.cars > 0 || carOutput === null)) carOutput = carLayer.render(scene, camera, outputWidth, outputHeight, time);
    } finally { shadows.autoUpdate = shadowAuto; shadows.needsUpdate = shadowNeeds; }

    // 3. World anti-aliasing and scale to output size.
    composeUniforms.shutter!.value = 0;
    if (temporalOn) {
      for (const target of histories) if (target.width !== outputWidth || target.height !== outputHeight) { target.setSize(outputWidth, outputHeight); historyValid = false; }
      const next = histories[historyIndex ^ 1]!;
      temporalWeights(jitter.x, jitter.y, tapWeights);
      temporal.uniforms.history!.value = histories[historyIndex]!.texture;
      temporal.uniforms.historyValid!.value = historyValid ? 1 : 0;
      const expose = shutterFraction(pipelineOptions.shutter, time - lastPoseTime,
        historyValid && !reducedMotion?.matches && !realFrame.reset && rung.scale >= .7 && !pipelineOptions.debug);
      if (expose > 0) clipToPrevious.multiplyMatrices(previousViewProjection, currentToWorld);
      composeUniforms.shutter!.value = expose;
      temporal.uniforms.feedback!.value = THREE.MathUtils.clamp(pipelineOptions.feedback, 0.02, 1);
      fullscreen.draw(renderer, temporal, next);
      historyIndex ^= 1; historyValid = true;
      composeUniforms.resolved!.value = next.texture;
      composeUniforms.fromWorld!.value = 0;
    } else {
      // The spatial resolve runs inside the car composite.
      composeUniforms.edgeFilter!.value = pipelineOptions.aa > 0 ? 1 : 0;
      composeUniforms.fromWorld!.value = 1;
      if (compiling) fullscreen.draw(renderer, temporal, histories[0]!);
    }
    const elapsed = time - lastPoseTime;
    lastPoseTime = time;
    previousViewProjection.copy(viewProjection);
    // 4. The cars over the world at output size.
    if (carOutput) carModule.bindCarLayer(composeUniforms, carOutput);
    fullscreen.draw(renderer, compose, composed);
    // 5. Reflections of world and cars on the wet receivers (½ x ½), stretched by the film's roughness.
    if (carOutput) carModule.bindCarLayer(reflectComposeUniforms, carOutput);
    // Share the trace and its depth with shadowed air, even when reflections and AO are individually disabled.
    airFade = volumeFade(airFade, rung.scale, elapsed, realFrame.reset);
    volume.update(race, camera, scene.fog, pipelineOptions.debug ? 0 : airFade * THREE.MathUtils.clamp(pipelineOptions.volumetric, 0, 4),
      reducedMotion?.matches ? 0 : time, rung.scale <= .8, realFrame);
    if (ssr || aoOn || volume.compose.volumeOn.value) {
      // The trace buffer, and the world's occlusion beside it (estimated here, blended with the other target's).
      const history = trace;
      traceIndex ^= 1; trace = traces[traceIndex]!;
      if (carOutput) carModule.bindCarLayer(traceUniforms, carOutput);
      traceUniforms.carRadianceOn!.value = pipelineOptions.carRadiance > 0 ? 1 : 0;
      traceUniforms.aoHistory!.value = history.textures[1];
      aoReprojection(aoViewProjection, camera.matrixWorld, traceUniforms.aoToHistory!.value as THREE.Matrix4);
      const p = camera.projectionMatrix.elements;
      (traceUniforms.aoProjection!.value as THREE.Vector4).set(p[0]!, p[5]!, p[8]!, p[9]!);
      (traceUniforms.aoParams!.value as THREE.Vector4).set(Math.max(0.05, pipelineOptions.aoRadius), Math.max(0, pipelineOptions.aoIntensity * (realLight().ao ?? 1)),
        Math.max(0, pipelineOptions.aoBias), (frame * 0.618034) % 1);
      traceUniforms.aoMaxPixels!.value = Math.max(2, pipelineOptions.aoMaxPixels);
      (traceUniforms.aoState!.value as THREE.Vector4).set(aoOn ? 1 : 0, aoValid ? 1 : 0, THREE.MathUtils.clamp(pipelineOptions.aoBlend, 0.02, 1),
        ((camera as THREE.PerspectiveCamera).far ?? 1e9) * SKY_DISTANCE_SHARE);
      fullscreen.draw(renderer, traceBuild, trace);
      aoViewProjection.copy(viewProjection);
      aoValid = aoOn && !compiling;
      reflectUniforms.traceBuffer!.value = trace.texture;
      reflectComposeUniforms.airMap!.value = trace.textures[1];
      reflectComposeUniforms.volumeMap!.value = trace.textures[2];
    }
    if (ssr) {
      updateReflectProgram(scene);
      const perspective = camera as THREE.PerspectiveCamera;
      rayProjection.copy(perspective.projectionMatrix);
      rayInverseProjection.copy(perspective.projectionMatrixInverse);
      rayCameraWorld.copy(perspective.matrixWorld);
      reflectUniforms.maxDistance!.value = pipelineOptions.ssrDistance;
      reflectUniforms.lampRadiance!.value = Math.max(0, pipelineOptions.lampRadiance);
      sideScatter.value = Math.max(0, pipelineOptions.sideScatter);
      traceFocal.value = camera.projectionMatrix.elements[5]! * traceSize.y / 2;
      const knee = Math.max(0, pipelineOptions.lensKnee);
      (reflectUniforms.carCeiling!.value as THREE.Vector2).set(knee, Math.max(knee + 1e-3, pipelineOptions.lensCeiling));
      reflectUniforms.steps!.value = Math.round(THREE.MathUtils.clamp(Math.min(pipelineOptions.ssrSteps, rung.ssrSteps), 4, 64));
      reflectUniforms.skyDistance!.value = (perspective.far ?? 1e9) * SKY_DISTANCE_SHARE;
      fullscreen.draw(renderer, reflect, reflected);
      // The pyramid only where a film stretches its reflection.
      if (pipelineOptions.stretch > 0 || compiling) drawStretch();
    }
    reflectComposeUniforms.reflections!.value = ssr ? pipelineOptions.ssr : 0;
    // The stones cost two taps and survive a lower world resolution.
    // Drop the three analytic wave layers with the other fine ripples.
    wetDetail.value = ssr && roadAggregate.value
      ? THREE.MathUtils.clamp(pipelineOptions.wetDetail, 0, 1) * THREE.MathUtils.smoothstep(rung.scale, .5, .8) : 0;
    reflectComposeUniforms.stretch!.value = pipelineOptions.stretch;
    updateRealSoakedTail(pipelineOptions.stretch > 0);
    reflectComposeUniforms.maxDistance!.value = pipelineOptions.ssrDistance;
    reflectComposeUniforms.debugView!.value = Math.round(THREE.MathUtils.clamp(pipelineOptions.debug, 0, 5));
    reflectComposeUniforms.aoDebugScale!.value = 1 / Math.max(1e-3, realLight().exposure * pipelineOptions.exposure);
    (reflectComposeUniforms.gatherRoughness!.value as THREE.Vector2).set(Math.max(0, pipelineOptions.gatherRough), Math.max(0, pipelineOptions.gatherSharp));
    renderer.setRenderTarget(lit);
    renderer.clear(false, true, false);
    fullscreen.draw(renderer, reflectCompose, lit);
    // 6. Late transparents (rain), depth-tested against world and cars, never in any history.
    drawLate(scene, camera);
    // 7. Bloom from the HDR frame, then exposure, the one tone map, grade and grain to the canvas.
    const light = realLight();
    const glare = Math.max(0, pipelineOptions.bloom) * light.bloom * 2;
    if (carOutput) carModule.bindCarLayer(outputUniforms, carOutput);
    output.uniforms.chasePartial!.value = !pipelineOptions.debug && chaseCoverage(chaseFade, movers);
    outputUniforms.carGlare!.value = THREE.MathUtils.clamp(pipelineOptions.carGlare, 0, 1);
    if (compiling || glare > 0) drawBloom(glare);
    else { output.uniforms.bloomCore!.value = 0; output.uniforms.bloomWide!.value = 0; }
    output.uniforms.halation!.value = Math.max(0, pipelineOptions.halation) * output.uniforms.bloomCore!.value;
    output.uniforms.dither!.value = Math.max(0, pipelineOptions.dither);
    exposure.copy(light.white).multiplyScalar(light.exposure * pipelineOptions.exposure);
    output.uniforms.tone!.value = Math.round(THREE.MathUtils.clamp(pipelineOptions.tone, 0, 2));
    output.uniforms.contrast!.value = THREE.MathUtils.clamp(pipelineOptions.contrast, 0.5, 2);
    output.uniforms.saturation!.value = THREE.MathUtils.clamp(pipelineOptions.saturation, 0, 2);
    output.uniforms.storyNight!.value = realFrame.night;
    windscreen.update(realFrame, !!pipelineOptions.debug);
    const seated = !pipelineOptions.debug && realFrame.view === 'cockpit';
    cockpitLens.set(seated ? .5 * outputHeight * camera.projectionMatrix.elements[5]! : 0,
      seated && aoOn ? THREE.MathUtils.clamp(pipelineOptions.ao * (light.ao ?? 1),0,1) : 0, carOutput?.cell ?? 1);
    nightLens(optics, realFrame, camera.projectionMatrix.elements[5]!, outputHeight,
      pipelineOptions.debug ? 0 : pipelineOptions.nightLens);
    selectPaintings(paintings, realFrame);
    projectSunrise(morningSun, viewProjection, realFrame.courseStyle === 2
      ? (1 - realFrame.rain) * (1 - realFrame.night) : 0);
    output.uniforms.splitTone!.value = THREE.MathUtils.clamp(pipelineOptions.splitTone, 0, 1);
    output.uniforms.grain!.value = pipelineOptions.grain;
    output.uniforms.grainClump!.value = pipelineOptions.grainClump > 0 ? 1 : 0;
    grainOffset.set((frame * 97) % GRAIN_TILE, (frame * 173) % GRAIN_TILE);
    output.uniforms.vignette!.value = pipelineOptions.vignette;
    output.uniforms.veil!.value = Math.max(0, pipelineOptions.veil);
    output.uniforms.chromaToe!.value = Math.max(0, pipelineOptions.chromaToe);
    output.uniforms.frame!.value = frame++ % 4096;
    if (!compiling) {
      const hdr = pipelineOptions.hdr > 0 && !pipelineOptions.debug;
      output.uniforms.displayPeak!.value = display.update(hdr) ? 4 : hdr ? 1 : 0;
    }
    renderer.setViewport(0, 0, outputWidth, outputHeight);
    fullscreen.draw(renderer, output, null);
  }

  return {
    beginFrame() {
      if (disposed) return;
      frameTimer.drop();
      if (!compiling && pipelineOptions.scale <= 0) frameTimer.begin();
    },
    async prepare(scene, camera, width, height, time) {
      if (disposed) return;
      // Run the exact frame with every draw replaced by an asynchronous compile, under the targets each draw uses. A
      // draw of the scene compiles only what that draw can show (its camera's layers, never the cars: the car layer
      // prepares its own), with the scene's lights for that camera: three's compile of a whole scene would also build
      // unlit variants of the whole street for the late layer, and world variants of the cars and the rain (Codex #12).
      // A preparation is a new course (or new car bodies): its frames start at full quality.
      restartScale();
      const render = renderer.render;
      const pending: Promise<unknown>[] = [];
      renderer.render = (object, activeCamera) => {
        pending.push(renderer.compileAsync(object === scene ? drawnBy(scene, activeCamera) : object, activeCamera, scene));
      };
      compiling = true;
      try {
        this.render(scene, camera, width, height, time);
        if (fleetDepth) pending.push(fleetDepth.prepare(renderer, scene, camera));
        pending.push(carLayer.prepare(scene, camera, Math.round(width), Math.round(height), time));
      } finally { renderer.render = render; compiling = false; }
      await Promise.all(pending);
      primeFronts = true;
    },
    render(scene, camera, width, height, time) {
      if (disposed || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;
      // The caller's state, before anything here changes it (a drawing-buffer resize resets the viewport).
      const savedTarget = renderer.getRenderTarget(), savedCubeFace = renderer.getActiveCubeFace();
      const savedMipmapLevel = renderer.getActiveMipmapLevel(), savedAutoClear = renderer.autoClear;
      const savedScissorTest = renderer.getScissorTest(), savedXrEnabled = renderer.xr.enabled;
      const savedClearAlpha = renderer.getClearAlpha();
      renderer.getClearColor(savedClearColor);
      renderer.getViewport(savedViewport);
      renderer.getScissor(savedScissor);
      if (savedTarget) saveOffscreen(savedTarget);
      const resized = resize(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
      renderer.getDrawingBufferSize(drawingBuffer);
      if (drawingBuffer.x !== outputWidth || drawingBuffer.y !== outputHeight || renderer.getPixelRatio() !== 1) {
        renderer.setDrawingBufferSize(outputWidth, outputHeight, 1);
      }
      // The frame that resizes the targets is not timed.
      if (!resized && !frameTimer.open && !compiling && pipelineOptions.scale <= 0) frameTimer.begin();
      try {
        renderer.xr.enabled = false;
        renderer.autoClear = false;
        renderer.setScissorTest(false);
        draw(scene, camera, time);
      } finally {
        frameTimer.end();
        // The canvas's viewport and scissor first (three applies them to whatever is bound), the caller's target last,
        // then an offscreen caller's own overrides on it.
        renderer.setRenderTarget(null);
        renderer.setViewport(savedViewport);
        renderer.setScissor(savedScissor);
        renderer.setScissorTest(savedScissorTest);
        renderer.setRenderTarget(savedTarget, savedCubeFace, savedMipmapLevel);
        if (savedTarget) restoreOffscreen(savedTarget);
        renderer.setClearColor(savedClearColor, savedClearAlpha);
        renderer.autoClear = savedAutoClear;
        renderer.xr.enabled = savedXrEnabled;
      }
    },
    setMovers(objects) {
      movers = objects;
      carLayer.setMovers(objects);
      fleetDepth?.dispose();
      fleetDepth = renderer.extensions?.has('WEBGL_multi_draw') ? new FleetDepth(objects) : undefined;
    },
    // Third pass: the frame count too, so the world after a cut does not depend on how long the pass ran before it.
    resetHistory() { carLayer.resetHistory(); lastFrameAt = -1; historyValid = false; aoValid = false; frame = 0; },
    dispose() {
      if (disposed) return;
      disposed = true;
      display.dispose();
      volume.dispose();
      releaseAo();
      census.release();
      fleetDepth?.dispose();
      carLayer.dispose();
      staticCache.dispose();
      grainTexture.dispose(); palette.dispose();
      for (const material of materials) material.dispose();
      fullscreen.dispose();
      frameTimer.dispose();
      for (const target of targets) target.dispose();
      shadowTarget.dispose();
      worldDepth.dispose();
    },
  };
}

/** The reflection trace buffer with occlusion/world depth/diffuse return (RGBA16F) and scattered light/front depth (RGBA16F). */
function traceTarget(name: string): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    count: 3, type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, stencilBuffer: false, generateMipmaps: false, samples: 0,
  });
  target.textures[0]!.name = `SORA real reflection trace buffer ${name}`;
  target.textures[1]!.name = `SORA real ambient occlusion ${name}`;
  target.textures[2]!.name = `SORA real scattered light ${name}`;
  for (const i of [1, 2]) target.textures[i]!.minFilter = target.textures[i]!.magFilter = THREE.NearestFilter;
  for (const texture of target.textures) texture.colorSpace = THREE.LinearSRGBColorSpace;
  return target;
}

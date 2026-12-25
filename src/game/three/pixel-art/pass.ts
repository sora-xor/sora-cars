import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ACCUMULATE_DEFAULTS, createAccumulate, type AccumulateOptions } from './accumulate';
import { ATMOSPHERE_DEFAULTS, createAtmosphereStage, type AtmosphereOptions } from './atmosphere';
import { FINISH_LIGHT_DEFAULTS, createFinishLightStage, type FinishLightOptions } from './finish-light';
import { CAR_DEFAULTS, carOptionsFromQuery, createCars, type CarOptions } from './cars';
import { createGiStage, GI_DEFAULTS, type GiOptions } from './gi';
import { pixelArtGrid, sameGrid, type PixelArtGrid } from './grid';
import { createLinework, LINEWORK_DEFAULTS, lineworkOptionsFromQuery, type LineworkOptions } from './linework';
import { PIXEL_PALETTE } from './palette';
import { createSurfaces, resolveWetFineWidth, SURFACE_DEFAULTS, surfaceOptionsFromQuery, type GroundEmitter, type GroundHazard, type SurfaceOptions } from './surfaces';
import {
  createDebugStage, createGradeStage, createLutBuilder, createNormalStage, createPaletteTextures,
  createQuantizeStage, createResolveStage, createSceneTarget, createSharedUniforms, createTargets, createUpscale,
  PIXEL_ART_DEBUG_VIEWS, TONE_MAPPING_IDS,
  type PixelArtDebugView, type PixelArtFrame, type PixelArtStage, type PixelArtToneMapping,
} from './stages';

export type { PixelArtDebugView, PixelArtFrame, PixelArtStage, PixelArtToneMapping } from './stages';
export { PIXEL_ART_DEBUG_VIEWS } from './stages';

/** Tunables. Angles are degrees; lightness values are OKLab L. Linework: linework.ts; surfaces and temporal: surfaces.ts; cars: cars.ts. */
export interface PixelArtOptions extends LineworkOptions, SurfaceOptions, CarOptions, AccumulateOptions, GiOptions, AtmosphereOptions,
  FinishLightOptions {
  /** 'renderer' follows renderer.toneMapping, the race pipeline's single choice. */
  toneMapping: PixelArtToneMapping | 'renderer';
  /** Multiplies renderer.toneMappingExposure (the global exposure). */
  exposure: number;
  /**
   * Refine round 4: a further exposure multiplier at dusk and sunrise (night 0), eased out toward night. Measured
   * against cutscene-style repaints of race frames, the dusk and sunrise frames sat a step dark in their midtones
   * (OKLab L median 0.18-0.28 against 0.23-0.36) while the nights matched.
   */
  dayExposure: number;
  /** Mid-chroma darks lose this fraction of chroma; saturated paint keeps it. */
  darkChromaCompression: number;
  /** Chroma range over which the compression fades out (paint above it is kept). */
  darkChromaLow: number;
  darkChromaHigh: number;
  /** Lightness above which the compression has faded out. */
  darkChromaEnd: number;
  /** Share of the dark-chroma compression skipped on car paint (1: none; distant liveries keep their hue). */
  carChromaKeep: number;
  /**
   * The same for highlights (white paint under amber lamps turns beige, not salmon). Refine round 4: 0.15 by day and
   * dusk (was 0.4): it turned the dusk windows' amber cream, where every repaint keeps them amber.
   */
  lightChromaCompression: number;
  lightChromaLow: number;
  lightChromaHigh: number;
  lightChromaStart: number;
  shadowHue: number;
  /**
   * Night darks: the hue the shadow drive turns world darks toward in the plum
   * band (plum and plum-brown, not blue-slate), its share (0 off) and the
   * lightness where the band starts and is full. Sky, cars and lamp-lit ground keep their drive.
   */
  plumHue: number;
  plumStrength: number;
  plumStart: number;
  plumFull: number;
  /** Night ground: upward ground darker than groundFloor (OKLab L) is lifted toward it by groundLift (0 off), away from lamp pools. */
  groundFloor: number;
  groundLift: number;
  shadowStrength: number;
  shadowChroma: number;
  /** Lightness below which the shadow drive is full, and above which it is gone. */
  shadowStart: number;
  shadowEnd: number;
  highlightHue: number;
  highlightStrength: number;
  highlightChroma: number;
  /** Lightness where the highlight drive starts, and where it is full. */
  highlightStart: number;
  highlightFull: number;
  /**
   * Chroma gain by day, dusk and sunrise. Refine round 4: 1.2; every cutscene-style repaint of the street routes' dusk
   * and afternoon frames is 15-35% more saturated than ours in every region (the street-routes session's measures)
   * except the painted sky, which already matched and keeps 1 (gradeSkyChroma).
   */
  chroma: number;
  /**
   * Refine round 4 (the user's rain-night target): at night (setNight 1) the
   * grade eases to these values: darks keep more chroma, the shadow drive
   * turns navy instead of violet and chroma rises, so a wet road reads navy
   * under saturated amber reflections. Dusk and sunrise keep the day values.
   */
  nightDarkChromaCompression: number;
  nightShadowHue: number;
  nightChroma: number;
  /**
   * Lightness stretch about contrastPivot (OKLab L): below the pivot by day `contrast`, at night `nightContrast`;
   * above it `contrastLight` and `nightContrastLight`, gentler, so lights glow without washing out (0 off).
   */
  contrast: number;
  nightContrast: number;
  contrastLight: number;
  nightContrastLight: number;
  contrastPivot: number;
  /**
   * 1 snaps the whole image to the 128-colour cutscene palette (the build until refine round 4); 0 (the default) keeps
   * the graded colour of every cell, with the palette for the drawn marks only (lines, rims, glints, halos). The
   * user's concept holds about 195,000 colours at its art grid. `?pixelPalette=lock` sets 1.
   */
  paletteLock: number;
  /** At night the highlights keep more chroma (lit windows stay amber, not cream): lightChromaCompression's night value. */
  nightLightChromaCompression: number;
  /** OKLab L the deepest darks are lifted toward: by day `floor`, at night `nightFloor` (0 off). */
  floor: number;
  nightFloor: number;
  /** Preserve physical warm illumination on dry daytime asphalt instead of applying the violet shadow drive. */
  dayRoadColourKeep: number;
  /**
   * At night, how far green and teal leaves turn toward olive and how much of the shadow drive's violet they are
   * spared (0 off, 1 all the way): the concept's street trees are dark olive with gold where the lamps catch them,
   * where the night grade turned ours teal and violet-grey.
   */
  nightFoliageOlive: number;
  /**
   * The share of the night contrast car paint takes (by day half, so liveries stay bright; 0-1). Refine round 4: all
   * of it at night, so the cars sit deep in the night like the concept's instead of reading as bright plastic.
   */
  nightCarContrast: number;
  /** Relative depth tolerance that groups samples into one surface layer. */
  depthTolerance: number;
  /** Band offset amplitude in bands (0 disables) and band size in OKLab L. */
  bandStrength: number;
  bandStep: number;
  /** Placeholder band offset feature size in art cells (only without the surface stage). */
  bandFeatureCells: number;
  /** Placeholder sky band offset relative to surfaces (only without the surface stage; see skyFieldScale). */
  bandSkyScale: number;
  /** Palette match weights: lightness and chroma axes. */
  lightnessWeight: number;
  chromaWeight: number;
  /** Output pixels blended at cell borders: 1 = sharp-bilinear, 0 = nearest. */
  upscaleSoftness: number;
  /**
   * MSAA samples of the supersampled scene render (capped by the GPU). Each art
   * cell already resolves S x S pixels, so two samples keep alpha-to-coverage
   * foliage (8+ coverage steps per cell) for less raster work than four.
   */
  sceneSamples: number;
}

export interface PixelArtPass {
  /** Compile the exact scene and fullscreen stages before their first GPU draw. */
  prepare(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, time: number): Promise<void>;
  /** Same contract as CinematicPass.render: physical output pixels; caller owns the camera. */
  render(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, time: number): void;
  /**
   * `resetHistory`: a new sample count also restarts the surfaces' colour history and the accumulation (the frame
   * governor's MSAA step: the held foliage, palette and glint decisions were made from the old coverage). Without it a
   * sample swap keeps them, as ?pixelBench=msaa's paired swaps always did.
   */
  configure(options: Partial<PixelArtOptions>, resetHistory?: boolean): void;
  /**
   * Keep the scene targets for these sample counts (and the current one) once
   * made, resized with the grid: `configure({ sceneSamples })` between them
   * swaps targets and allocates only the first time (the frame governor's MSAA
   * step). Spares for other counts are released.
   */
  keepSceneSamples(samples: readonly number[]): void;
  /**
   * After a rendered frame, give the paths a live switch would take their
   * first draw: the whole scene (frustum culling off) into the target of each
   * kept sample count, the current one included (the next frame clears it),
   * and the reflect composite's handoff for the other GI setting (with GI on:
   * graded into the wet target, or the grade stage alone, and the night
   * radiance chain; with it off: the GI radiance chain and composite and
   * the ungraded handoff). The frame governor's steps then allocate no target and
   * build no pipeline mid-race. Every target written here is one the next frame
   * rewrites before reading, and no stage runs: no history moves, so the next
   * frame is the one it would have been.
   */
  warmSwitches(scene: THREE.Scene, camera: THREE.Camera): void;
  options(): PixelArtOptions;
  /** Live shared asphalt-relief strength, without allocating a settings snapshot each frame. */
  readonly roadReliefStrength: number;
  /** Whether the wet road is painted (wetPaint with the waves on), for the tail-lamp streak mesh; no snapshot allocated. */
  readonly wetPaintActive: boolean;
  /** Width of a fine wet-road reflection in art cells. Zero selects the earlier tail-lamp streak. */
  readonly wetFineWidth: number;
  /** Round 25 (cars): carTailReflect, read by the world's tail-lamp reflections. */
  readonly carTailReflect: number;
  readonly carWheelFinish: number;
  readonly carFxPaint: number;
  readonly carFxSpray: number;
  setDebugView(view: PixelArtDebugView): void;
  debugView(): PixelArtDebugView;
  /** Insert an art-resolution stage after a named stage (resolve, normals, grade, quantize, ...). */
  insertStage(stage: PixelArtStage, after: string): void;
  stageNames(): string[];
  grid(): PixelArtGrid | null;
  /** Road wetness (the road finish's 0.6 damp dusk .. 1 rain) and rain (0-1) for wet-ground reflections. */
  setWetness(wetness: number, rain: number): void;
  /** How much of the night grade applies (0 day, dusk and sunrise .. 1 night); see nightShadowHue. */
  setNight(night: number): void;
  /** Round 23: the share of the screen-space ambient fill the hour allows (0 .. 1, 1 by default; world.ts GI_FILL_NIGHT). */
  setGiFill(fill: number): void;
  /** The frame governor's GI fade (0 .. 1, 1 the configured picture): scales the bounce live, no history touched. */
  setGiFade(fade: number): void;
  /** Round 25 (atmosphere.ts): the painted sun's direction, the sky's horizon colours toward and away from it (display sRGB) and the hour's sun glow. */
  setAtmosphere(sun: THREE.Vector3, toward: THREE.Color, away: THREE.Color, glow: number): void;
  /** Round 25 second pass (finish-light.ts): the mood's daylight (0 night, .45 dusk, 1 dawn and day) for the value framing. */
  setDaylight(daylight: number): void;
  /** Rigid moving objects (the cars, at most 8), anchored in their own frame and reprojected with their motion. */
  setMovers(objects: readonly THREE.Object3D[]): void;
  /** Drop the temporal history (camera cut, course change, seek). */
  resetHistory(): void;
  /** Spot lights whose pools become lit-ground flecks (street-lamp pools, shop lights, headlights; at most 16, read every frame). */
  setPoolLights(lights: readonly THREE.SpotLight[]): void;
  /** This frame's lamp heads and bright windows for the analytic wet-ground columns (the first `count`, at most 16). */
  setGroundEmitters(emitters: readonly GroundEmitter[], count: number): void;
  /** Ambient irradiance on upward ground (key, fill, environment), the reference the lamp pools are measured against. */
  setGroundAmbient(irradiance: THREE.Color): void;
  /** This frame's race hazards on the road (oil slicks, at most 8): drawn as flat outlined dark gloss. */
  setHazards(hazards: readonly GroundHazard[], count: number): void;
  /** Livery colour (sRGB hex) of a mover slot: distant cars are drawn in their livery ramp. */
  setMoverColour(slot: number, hex: string): void;
  /** Inspection: the local box of each mover slot (null when inactive). */
  moverBounds(): ({ min: number[]; max: number[] } | null)[];
  /**
   * Inspection (capture tools, never the frame loop): the named debug views of
   * the frame just drawn, as art-resolution RGBA8 rows from the top, read after
   * the frame so every view shows the same frame (null before the first frame).
   */
  inspectViews(views: readonly PixelArtDebugView[]): { width: number; height: number; views: Record<string, Uint8Array> } | null;
  /**
   * Inspection (perf tools, never the frame loop): re-runs the art-resolution
   * stages of the last frame `iterations` times (no scene render), waits for
   * the GPU (the upscale to the canvas and a 1-px read) and returns the mean
   * milliseconds per run ('all') and, when `perStage`, each stage's cost from
   * prefix timing (the chain up to it minus the chain before it; 'upscale' is
   * the upscale alone).
   */
  benchStages(iterations: number, perStage?: boolean): Record<string, number> | null;
  /** Inspection: this frame's camera sideways travel (m) and yaw change (rad) behind the ground's scroll registers. */
  scrollStep(): { side: number; turn: number; heading: readonly number[] };
  dispose(): void;
}

/** Round 26: the most rectangles a layer frame draws its cells in (more: every cell). */
export const LAYER_MAX_QUADS = 1024;

const DEFAULTS: PixelArtOptions = {
  toneMapping: 'renderer', exposure: 1, dayExposure: 1.45,
  darkChromaCompression: 0.45, darkChromaLow: 0.06, darkChromaHigh: 0.13, darkChromaEnd: 0.5, carChromaKeep: 1,
  lightChromaCompression: 0.15, lightChromaLow: 0.1, lightChromaHigh: 0.18, lightChromaStart: 0.66,
  shadowHue: 295, plumHue: 335, plumStrength: 0, plumStart: 0.13, plumFull: 0.26, groundFloor: 0.22, groundLift: 0, shadowStrength: 0.9, shadowChroma: 0.025, shadowStart: 0.22, shadowEnd: 0.5,
  highlightHue: 78, highlightStrength: 0.8, highlightChroma: 0.04, highlightStart: 0.6, highlightFull: 0.9,
  // October 31: separate lit surfaces from shade without lifting the entire frame. A .14 night floor restores
  // Kanda's shadow values; the .2 daytime upper stretch opens Nara's highlights while leaving its dark road alone.
  chroma: 1.2, nightDarkChromaCompression: 0.45, nightShadowHue: 272, nightChroma: 1.3, contrast: 0, nightContrast: 0.5, contrastLight: 0.2,
  nightContrastLight: 0.12, contrastPivot: 0.38, nightLightChromaCompression: 0.1, floor: 0, nightFloor: 0.14, nightFoliageOlive: 0.7, nightCarContrast: 1, paletteLock: 0,
  // Finish pass (November 12): 0 (was 1). The guard now acts only in a late-day route's golden hours (Tokyo's sunrise and
  // Nikko measure the same with or without it), where it kept the asphalt orange-brown (OKLab hue 26-51) under the
  // true-light repaints' slate and mauve (hue 306-354; Sarusawa's sunlit road 15). Off, every golden-hour road takes its
  // repaint's hue: summed b gap to the repaints over five scenes 0.126 to 0.053.
  dayRoadColourKeep: 0,
  depthTolerance: 0.06,
  // Refine round 4 (the user's rain-night target, "it looks shabby"): no band offset (the full-colour image needs no
  // dither between palette entries), and a crisper upscale.
  bandStrength: 0, bandStep: 0.07, bandFeatureCells: 2, bandSkyScale: 0.35,
  lightnessWeight: 1.6, chromaWeight: 1,
  upscaleSoftness: 0.4, sceneSamples: 4,
  ...LINEWORK_DEFAULTS,
  ...SURFACE_DEFAULTS,
  ...GI_DEFAULTS,
  ...ATMOSPHERE_DEFAULTS,
  ...FINISH_LIGHT_DEFAULTS,
  ...CAR_DEFAULTS,
  ...ACCUMULATE_DEFAULTS,
  // The orphan-cell cleanup mended palette speckle; in full colour it only erased one-cell detail (lettering strokes,
  // eyes), so it runs with the palette lock (?pixelPalette=lock) alone.
  cleanup: 0,
  // Temporal accumulation steadied palette flicker but smeared everything that moves against the world: walkers'
  // faces and clothes ghosted into blurs (refine round 4). The index hold (temporal) still steadies the line stages.
  temporalAccumulate: 0,
};

/**
 * Round 26 (the real picture): a private instance draws only the car layer (real/car-layer.ts) at its own grid. It
 * leaves the canvas alone (no drawing-buffer resize, no upscale), registers no debug handle and reads no query options.
 */
export interface PixelArtLayerMode {
  /** The direct HDR export reads the scene, resolved depth and part mask. */
  linearExport?(): PixelArtStage | null;
  /** The private scene target is bound and about to be cleared. */
  beforeClear?(scene: THREE.Scene, camera: THREE.Camera): void;
  grid(outputWidth: number, outputHeight: number): PixelArtGrid;
  /**
   * The art cells to draw this frame, or null for every cell (critique 2 F3): the scene pass is scissored to their
   * bounds and every stage drawn into a grid-sized target covers their rectangles only. The rest of each target keeps
   * its cells: the layer answers for them (they hold the empty cells its objects left in the frames before).
   */
  cells?(): PixelArtLayerCells | null;
}

/** Round 26: a layer frame's drawn cells (PixelArtLayerMode.cells). */
export interface PixelArtLayerCells {
  /** `count` rectangles of cells, x0 y0 x1 y1 each (from the grid's bottom-left, ends exclusive). */
  readonly quads: Float32Array;
  readonly count: number;
  /** Their bounds: x, y, width, height (cells). */
  readonly bounds: THREE.Vector4;
}

/**
 * Hand-drawn pixel-art finish (docs/pixel-art-renderer.md): the detailed 3D
 * scene is rendered at S x the art grid, resolved to one colour per art cell,
 * graded and tone-mapped once, snapped to the cutscene palette and upscaled to
 * the backing canvas. Every intermediate lives on an explicit target. Stages:
 * resolve, normals, carMask, surface, reflect, gi, grade, atmosphere, carPaint, accumulate,
 * quantize, temporal, lines, carLines, glints, glow, cleanup, foliage, sparkle,
 * finishLight (then the optional debug view and upscale).
 */
export function createPixelArtPass(renderer: THREE.WebGLRenderer, layer?: PixelArtLayerMode): PixelArtPass {
  const shared = createSharedUniforms();
  const targets = createTargets(renderer);
  const palette = createPaletteTextures(PIXEL_PALETTE);
  shared.paletteColors.value = palette.colors;
  shared.paletteLab.value = palette.lab;
  shared.paletteRamps.value = palette.ramps;
  shared.paletteLut.value = targets.lut.texture;
  shared.paletteSize.value = PIXEL_PALETTE.size;
  // Paired MSAA benchmarks alternate targets every frame: they keep every spare. Otherwise only the
  // sample counts the frame governor asked for stay allocated (keepSceneSamples).
  const keepAllSpares = searchParam('pixelBench') === 'msaa';
  const spareSceneTargets = new Map<number, THREE.WebGLRenderTarget>();
  const keptSamples = new Set<number>();
  const clampSamples = (samples: number) => Math.max(0, Math.min(Math.round(samples), renderer.capabilities.maxSamples));
  const bindScene = () => { shared.sceneColor.value = targets.scene.texture; shared.sceneDepth.value = targets.scene.depthTexture; };
  bindScene();
  shared.resolvedColor.value = targets.resolved.textures[0]!;
  shared.resolvedData.value = targets.resolved.textures[1]!;
  shared.materialCoverage.value = targets.resolved.textures[2]!;
  shared.normals.value = targets.normals.texture;

  const lut = createLutBuilder(shared);
  const resolve = createResolveStage(shared);
  const grade = createGradeStage(shared);
  const quantize = createQuantizeStage(shared);
  const upscale = createUpscale(shared);
  const linework = createLinework(shared, PIXEL_PALETTE, grade.uniforms.toneMappingExposure, quantize.uniforms.paletteFull);
  const surfaces = createSurfaces(shared, PIXEL_PALETTE,
    { exposure: grade.uniforms.toneMappingExposure, lutWeights: lut.weights, band: quantize.uniforms, key: linework.carHandoff,
      grade: { uniforms: grade.uniforms, done: grade.done }, separateRoad: !!layer });
  const { surface, reflect, temporal, sparkle } = surfaces.stages;
  const gi = createGiStage(shared, grade, surfaces.reflectReady);
  const atmosphere = createAtmosphereStage(shared, grade.uniforms.toneMappingExposure);
  const finishLight = createFinishLightStage(shared, linework.carHandoff);
  finishLight.setLampHeads(surfaces.lampHeads);
  const debug = createDebugStage(shared, quantize.uniforms, gi);
  linework.setLampHeads(surfaces.lampHeads);
  const cars = createCars(shared, PIXEL_PALETTE, { directDepth: !!layer?.linearExport, movers: surfaces.movers, exposure: grade.uniforms.toneMappingExposure,
    key: linework.carHandoff, band: quantize.uniforms, glints: linework.glintUniforms, lampHeads: surfaces.lampHeads });
  const accumulate = createAccumulate(shared, { movers: surfaces.movers, speedParams: surfaces.speedParams, reflectReady: surfaces.reflectReady,
    scrollRows: surfaces.scrollRows, scrollParams: surfaces.scrollParams, band: quantize.uniforms });
  const [lines, glints, ...afterGlints] = linework.stages;
  const stages: PixelArtStage[] = [resolve.stage, createNormalStage(shared), cars.stages.mask, surface, reflect, gi.stage, grade.stage,
    atmosphere.stage, cars.stages.paint, accumulate.stage, quantize.stage, temporal, lines!, cars.stages.lines, glints!, ...afterGlints, sparkle,
    finishLight.stage];
  const quad = new FullScreenQuad();
  const compileGeometry = new THREE.PlaneGeometry(2, 2), compileCamera = new THREE.Camera();
  let compiling: Promise<unknown>[] | null = null;

  const settings: PixelArtOptions = { ...DEFAULTS };
  let lutDirty = true;
  let debugIndex = 0;
  let grid: PixelArtGrid | null = null;
  let imageIndex = 0;
  let disposed = false;
  const lastViewProjection = new THREE.Matrix4();
  let hasLast = false;
  const unculled: THREE.Object3D[] = [];

  const drawingBuffer = new THREE.Vector2();
  const savedViewport = new THREE.Vector4();
  const savedScissor = new THREE.Vector4();
  const savedClearColor = new THREE.Color();
  // The caller's renderer state, put back after the pass draws (render, warmSwitches; neither runs inside the other).
  const caller = {
    target: null as THREE.WebGLRenderTarget | null, cubeFace: 0, mipmapLevel: 0,
    autoClear: true, autoClearColor: true, autoClearDepth: true, autoClearStencil: true, scissorTest: false, xr: false,
    toneMapping: THREE.NoToneMapping as THREE.ToneMapping, outputColorSpace: THREE.SRGBColorSpace as string, clearAlpha: 1,
  };
  function saveRendererState() {
    caller.target = renderer.getRenderTarget();
    caller.cubeFace = renderer.getActiveCubeFace();
    caller.mipmapLevel = renderer.getActiveMipmapLevel();
    caller.autoClear = renderer.autoClear;
    caller.autoClearColor = renderer.autoClearColor;
    caller.autoClearDepth = renderer.autoClearDepth;
    caller.autoClearStencil = renderer.autoClearStencil;
    caller.scissorTest = renderer.getScissorTest();
    caller.xr = renderer.xr.enabled;
    caller.toneMapping = renderer.toneMapping;
    caller.outputColorSpace = renderer.outputColorSpace;
    caller.clearAlpha = renderer.getClearAlpha();
    renderer.getClearColor(savedClearColor);
    renderer.getViewport(savedViewport);
    renderer.getScissor(savedScissor);
    // The pass's own state: linear HDR into render targets (Three tone-maps only at the canvas; the grade stage applies the single tone map).
    renderer.xr.enabled = false;
    renderer.autoClear = false;
    renderer.autoClearColor = renderer.autoClearDepth = renderer.autoClearStencil = true;
    renderer.setScissorTest(false);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  }
  function restoreRendererState() {
    renderer.setRenderTarget(caller.target, caller.cubeFace, caller.mipmapLevel);
    renderer.setViewport(savedViewport);
    renderer.setScissor(savedScissor);
    renderer.setScissorTest(caller.scissorTest);
    renderer.setClearColor(savedClearColor, caller.clearAlpha);
    renderer.autoClear = caller.autoClear;
    renderer.autoClearColor = caller.autoClearColor;
    renderer.autoClearDepth = caller.autoClearDepth;
    renderer.autoClearStencil = caller.autoClearStencil;
    renderer.xr.enabled = caller.xr;
    renderer.toneMapping = caller.toneMapping;
    renderer.outputColorSpace = caller.outputColorSpace;
    caller.target = null;
  }

  // Round 26 (layer mode): this frame's drawn cells (PixelArtLayerMode.cells) as clip-space rectangles, one draw.
  let cells: PixelArtLayerCells | null = null;
  // Only a layer draws rectangles: the pixel picture's pass holds no room for them (Codex review 3 #12).
  const tileQuads = layer ? LAYER_MAX_QUADS : 0;
  const tileGeometry = new THREE.BufferGeometry();
  const tilePositions = new THREE.BufferAttribute(new Float32Array(tileQuads * 6 * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const tileUvs = new THREE.BufferAttribute(new Float32Array(tileQuads * 6 * 2), 2).setUsage(THREE.DynamicDrawUsage);
  tileGeometry.setAttribute('position', tilePositions).setAttribute('uv', tileUvs);
  const tileMesh = new THREE.Mesh(tileGeometry);
  tileMesh.frustumCulled = false;
  const tileCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  /** Samples per cell of a grid-sized target (0: any other, the LUT included). */
  const gridScale = (target: THREE.WebGLRenderTarget) => {
    const g = grid, scale = g ? target.width / g.artWidth : 0;
    return g && target !== targets.lut && Number.isInteger(scale) && scale >= 1 && target.height === g.artHeight * scale ? scale : 0;
  };
  /** This frame's rectangles into the tile mesh (two triangles each, the stages' vertex: clip-space position, uv). */
  const fillTiles = (c: PixelArtLayerCells, g: PixelArtGrid) => {
    const p = tilePositions.array as Float32Array, t = tileUvs.array as Float32Array;
    for (let i = 0; i < c.count; i++) {
      const x0 = c.quads[i * 4]! / g.artWidth * 2 - 1, y0 = c.quads[i * 4 + 1]! / g.artHeight * 2 - 1;
      const x1 = c.quads[i * 4 + 2]! / g.artWidth * 2 - 1, y1 = c.quads[i * 4 + 3]! / g.artHeight * 2 - 1;
      const corners = [x0, y0, x1, y0, x1, y1, x0, y0, x1, y1, x0, y1];
      for (let k = 0; k < 6; k++) {
        const x = corners[k * 2]!, y = corners[k * 2 + 1]!, v = i * 6 + k;
        p[v * 3] = x; p[v * 3 + 1] = y; p[v * 3 + 2] = 0;
        t[v * 2] = (x + 1) / 2; t[v * 2 + 1] = (y + 1) / 2;
      }
    }
    tilePositions.clearUpdateRanges(); tilePositions.addUpdateRange(0, c.count * 18); tilePositions.needsUpdate = true;
    tileUvs.clearUpdateRanges(); tileUvs.addUpdateRange(0, c.count * 12); tileUvs.needsUpdate = true;
    tileGeometry.setDrawRange(0, c.count * 6);
  };
  const draw = (material: THREE.RawShaderMaterial, target: THREE.WebGLRenderTarget | null) => {
    if (cells && target && !compiling && target !== targets.scene && gridScale(target) > 0) {
      renderer.setRenderTarget(target);
      tileMesh.material = material;
      renderer.render(tileMesh, tileCamera);
      return;
    }
    renderer.setRenderTarget(target);
    if (compiling) {
      compiling.push(renderer.compileAsync(new THREE.Mesh(compileGeometry, material), compileCamera));
      return;
    }
    quad.material = material;
    quad.render(renderer);
  };
  const frame: PixelArtFrame & { scene: THREE.Scene; camera: THREE.Camera; grid: PixelArtGrid; time: number } = {
    renderer, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), grid: pixelArtGrid(1, 1), time: 0,
    uniforms: shared, targets, draw,
    beginImageWrite: () => targets.images[1 - imageIndex]!,
    endImageWrite: () => { imageIndex = 1 - imageIndex; shared.image.value = targets.images[imageIndex]!.texture; },
  };

  let deferredResolve = false;
  let deferredCells: PixelArtLayerCells | null = null;
  function renderStages(list: readonly PixelArtStage[], count: number) {
    const direct = layer?.linearExport?.();
    // The direct export already reads HDR from the scene at one sample.
    // Its ID draw stores full float depth and the sky bit in a single R32F channel.
    // Keep the ordinary draw in preflight so debug never links it mid-race.
    const single = !!direct?.enabled && !compiling && list === stages && !debug.stage.enabled && cars.stages.mask.enabled
      && frame.grid.supersample === 1 && targets.scene.samples === 0 && settings.depthTolerance >= 0
      && targets.scene.width === frame.grid.artWidth && targets.scene.height === frame.grid.artHeight
      && shared.artCameraNear.value > 0 && shared.artCameraFar.value > shared.artCameraNear.value && shared.artCameraFar.value < 1e20;
    if (!compiling) {
      deferredResolve = single;
      deferredCells = single ? cells : null;
    }
    for (let i = 0; i < count; i++) {
      const stage = list[i]!;
      if (direct && stage !== resolve.stage && stage !== cars.stages.mask && stage !== direct) continue;
      if (single && stage === resolve.stage) continue;
      if (compiling && stage.prepare) {
        stage.prepare(frame);
        continue;
      }
      if (!stage.enabled) continue;
      if (direct && stage === cars.stages.mask) {
        cars.renderLinearMask(frame, single);
        continue;
      }
      // An inserted stage between the two must see the ordinary car output.
      if (stage === cars.stages.lines && i + 1 < count && list[i + 1] === glints && glints?.enabled
        && cars.renderLinesWithGlints(frame)) {
        i++;
      } else {
        stage.render(frame);
      }
    }
  }

  let night = 0;
  let roadWetness = 1;
  const updateRoadColour = () => {
    const keep = Number.isFinite(settings.dayRoadColourKeep) ? THREE.MathUtils.clamp(settings.dayRoadColourKeep, 0, 1) : 0;
    grade.uniforms.gradeRoadColour.value = keep * (1 - night) * (1 - THREE.MathUtils.smoothstep(roadWetness, .2, .5));
  };
  function applySettings() {
    const radians = Math.PI / 180, lerp = THREE.MathUtils.lerp;
    grade.uniforms.darkChroma.value.set(lerp(settings.darkChromaCompression, settings.nightDarkChromaCompression, night), settings.darkChromaLow,
      settings.darkChromaHigh, settings.darkChromaEnd);
    grade.uniforms.lightChroma.value.set(lerp(settings.lightChromaCompression, settings.nightLightChromaCompression, night), settings.lightChromaLow,
      settings.lightChromaHigh, settings.lightChromaStart);
    grade.uniforms.shadowDrive.value.set(lerp(settings.shadowHue, settings.nightShadowHue, night) * radians, settings.shadowStrength, settings.shadowChroma);
    grade.uniforms.shadowRange.value.set(settings.shadowStart, settings.shadowEnd);
    grade.uniforms.plumDrive.value.set(settings.plumHue * radians, THREE.MathUtils.clamp(settings.plumStrength, 0, 1),
      settings.plumStart, Math.max(settings.plumStart + 1e-3, settings.plumFull));
    grade.uniforms.groundFloor.value.set(THREE.MathUtils.clamp(settings.groundFloor, 0.05, 0.5), THREE.MathUtils.clamp(settings.groundLift, 0, 1), 0.5);
    grade.uniforms.highlightDrive.value.set(settings.highlightHue * radians, settings.highlightStrength, settings.highlightChroma);
    grade.uniforms.highlightRange.value.set(settings.highlightStart, settings.highlightFull);
    grade.uniforms.chromaGain.value = lerp(settings.chroma, settings.nightChroma, night);
    grade.uniforms.gradeSkyChroma.value = lerp(1, settings.nightChroma, night);
    grade.uniforms.gradeContrast.value.set(Math.max(0, lerp(settings.contrast, settings.nightContrast, night)), settings.contrastPivot,
      Math.max(0, lerp(settings.contrastLight, settings.nightContrastLight, night)));
    grade.uniforms.gradeFloor.value = Math.max(0, lerp(settings.floor, settings.nightFloor, night));
    grade.uniforms.gradeFoliage.value.set(.3 * night, .5 * night, THREE.MathUtils.clamp(settings.nightFoliageOlive, 0, 1) * night);
    grade.uniforms.gradeCarContrast.value = lerp(.5, THREE.MathUtils.clamp(settings.nightCarContrast, 0, 1), night);
    grade.uniforms.carChromaKeep.value = THREE.MathUtils.clamp(settings.carChromaKeep, 0, 1);
    updateRoadColour();
    resolve.depthTolerance.value = settings.depthTolerance;
    quantize.uniforms.bandStrength.value = settings.bandStrength;
    quantize.uniforms.paletteFull.value = settings.paletteLock > 0 ? 0 : 1;
    quantize.uniforms.bandStep.value = settings.bandStep;
    quantize.uniforms.bandFeatureCells.value = settings.bandFeatureCells;
    quantize.uniforms.bandSkyScale.value = settings.bandSkyScale;
    upscale.softness.value = settings.upscaleSoftness;
    const samples = clampSamples(settings.sceneSamples);
    if (samples !== targets.scene.samples) {
      const previous = targets.scene;
      const spare = spareSceneTargets.get(samples);
      spareSceneTargets.delete(samples);
      targets.scene = spare ?? createSceneTarget(samples);
      if (grid) targets.scene.setSize(grid.sceneWidth, grid.sceneHeight);
      bindScene();
      if (keepAllSpares || keptSamples.has(previous.samples)) spareSceneTargets.set(previous.samples, previous);
      else previous.dispose();
    }
    linework.configure(settings);
    gi.configure(settings);
    atmosphere.configure(settings);
    finishLight.configure(settings);
    surfaces.configure(settings, gi.stage.enabled);
    cars.configure(settings);
    accumulate.configure(settings);
    // The temporal stage snaps to the palette itself: the quantize pass runs only without it.
    quantize.stage.enabled = !temporal.enabled;
    if (lut.weights.value.x !== settings.lightnessWeight || lut.weights.value.y !== settings.chromaWeight) {
      lut.weights.value.set(settings.lightnessWeight, settings.chromaWeight);
      lutDirty = true;
    }
  }
  applySettings();

  function disposeSpareSceneTargets() {
    for (const target of spareSceneTargets.values()) target.dispose();
    spareSceneTargets.clear();
  }
  function resize(next: PixelArtGrid) {
    grid = next;
    // Benchmark spares are dropped; the governor's are resized (its next warmSwitches draws into them).
    for (const [samples, target] of spareSceneTargets) {
      if (keptSamples.has(samples)) target.setSize(next.sceneWidth, next.sceneHeight);
      else { target.dispose(); spareSceneTargets.delete(samples); }
    }
    targets.scene.setSize(next.sceneWidth, next.sceneHeight);
    for (const target of [targets.resolved, targets.normals, targets.graded, ...targets.images]) {
      target.setSize(next.artWidth, next.artHeight);
    }
    for (const stage of stages) stage.setSize(next);
    debug.stage.setSize(next);
    shared.artSize.value.set(next.artWidth, next.artHeight);
    shared.artOutputSize.value.set(next.outputWidth, next.outputHeight);
    shared.artSupersample.value = next.supersample;
    hasLast = false;
  }

  function updateCamera(camera: THREE.Camera) {
    const projection = camera as THREE.PerspectiveCamera | THREE.OrthographicCamera;
    const perspective = camera.projectionMatrix.elements[11] === -1;
    shared.artCameraNear.value = projection.near;
    shared.artCameraFar.value = projection.far;
    shared.artCameraPerspective.value = perspective ? 1 : 0;
    shared.artCellWorldScale.value = 2 / (camera.projectionMatrix.elements[5]! * shared.artSize.value.y);
    shared.artProjection.value.copy(camera.projectionMatrix);
    shared.artProjectionInverse.value.copy(camera.projectionMatrixInverse);
    shared.artCameraWorld.value.copy(camera.matrixWorld);
    shared.artPreviousViewProjection.value.copy(lastViewProjection);
    shared.artHasPrevious.value = hasLast ? 1 : 0;
    lastViewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    hasLast = true;
  }

  const pass: PixelArtPass = {
    async prepare(scene, camera, width, height, time) {
      const pending: Promise<unknown>[] = [], wasLutDirty = lutDirty, previousImage = imageIndex;
      compiling = pending;
      try { pass.render(scene, camera, width, height, time); }
      finally {
        compiling = null; lutDirty = wasLutDirty; imageIndex = previousImage; hasLast = false;
        pass.resetHistory();
      }
      await Promise.all(pending);
    },
    render(scene, camera, width, height, time) {
      if (disposed || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;
      // A layer's grid is its own option (it can change at a fixed output size): ask it every frame.
      if (layer || !grid || grid.outputWidth !== Math.max(1, Math.round(width))
        || grid.outputHeight !== Math.max(1, Math.round(height))) {
        const next = layer ? layer.grid(width, height) : pixelArtGrid(width, height);
        if (!sameGrid(grid, next)) resize(next);
      }
      const current = grid!;
      frame.scene = scene; frame.camera = camera; frame.grid = current; frame.time = time;

      renderer.getDrawingBufferSize(drawingBuffer);
      if (!layer && (drawingBuffer.x !== current.outputWidth || drawingBuffer.y !== current.outputHeight
        || renderer.getPixelRatio() !== 1)) {
        renderer.setDrawingBufferSize(current.outputWidth, current.outputHeight, 1);
      }

      saveRendererState();
      const savedToneMapping = caller.toneMapping;
      try {
        if (lutDirty && !layer?.linearExport?.()) { draw(lut.material, targets.lut); lutDirty = false; }

        // A layer draws only its objects' cells (none while compiling): the scene pass scissored to their bounds, the
        // stages over their rectangles.
        cells = layer && !compiling ? layer.cells?.() ?? null : null;
        if (cells && (cells.count > LAYER_MAX_QUADS || gridScale(targets.scene) === 0)) cells = null;
        if (cells) {
          fillTiles(cells, current);
          targets.scene.scissor.copy(cells.bounds).multiplyScalar(gridScale(targets.scene));
        }
        targets.scene.scissorTest = cells !== null;
        renderer.setRenderTarget(targets.scene);
        // three.js clears inside render(), after the shadow map: clearing first opened the multisampled scene pass,
        // which the shadow pass then interrupted, storing and reloading every sample.
        renderer.autoClear = true;
        if (compiling) compiling.push(renderer.compileAsync(scene, camera));
        else {
          layer?.beforeClear?.(scene, camera);
          renderer.render(scene, camera);
        }
        renderer.autoClear = false;

        updateCamera(camera);
        shared.artTime.value = time;
        grade.uniforms.toneMapper.value = TONE_MAPPING_IDS[settings.toneMapping === 'renderer'
          ? pipelineToneMapping(savedToneMapping) : settings.toneMapping];
        const dayLift = THREE.MathUtils.lerp(settings.dayExposure, 1, night);
        grade.uniforms.toneMappingExposure.value = renderer.toneMappingExposure * settings.exposure * dayLift;
        grade.uniforms.gradeSkyExposure.value = 1 / Math.max(dayLift, 1e-3);
        shared.hdr.value = shared.resolvedColor.value;
        shared.image.value = targets.images[imageIndex]!.texture;
        for (const stage of stages) stage.beginFrame?.(frame);
        renderStages(stages, stages.length);
        if (debug.stage.enabled) debug.stage.render(frame);

        if (!layer) {
          renderer.setRenderTarget(null);
          renderer.setViewport(0, 0, current.outputWidth, current.outputHeight);
          draw(upscale.material, null);
        }
      } finally {
        shared.resolvedData.value = targets.resolved.textures[1]!;
        shared.artSignedDepth.value = false;
        targets.scene.scissorTest = false; cells = null;
        restoreRendererState();
      }
    },
    configure(options, resetHistory = false) {
      if (disposed) return;
      const oldBounce = settings.giBounce, oldAmbient = settings.giAmbient, oldSamples = targets.scene.samples;
      const oldFineWidth = resolveWetFineWidth(settings), oldGrain = settings.wetFineGrain, oldRoadGlow = settings.wetRoadGlow > 0;
      for (const key of Object.keys(options) as (keyof PixelArtOptions)[]) {
        const value = options[key];
        if (key === 'toneMapping') {
          if (value === 'renderer' || (typeof value === 'string' && value in TONE_MAPPING_IDS)) {
            settings.toneMapping = value as PixelArtOptions['toneMapping'];
          }
        } else if (key in DEFAULTS && typeof value === 'number' && Number.isFinite(value)) {
          (settings as unknown as Record<string, number>)[key] = key === 'giBounce' || key === 'giAmbient'
            ? THREE.MathUtils.clamp(value, 0, 4) : value;
        }
      }
      applySettings();
      const fineWidth = resolveWetFineWidth(settings);
      // A new sample count changes the material coverage the held foliage, palette and glint decisions were made from
      // (reset when the caller asks: the governor's step, not a benchmark's paired swaps).
      if (settings.giBounce !== oldBounce || (settings.giBounce > 0 && settings.giAmbient !== oldAmbient) || (resetHistory && targets.scene.samples !== oldSamples)
          || fineWidth !== oldFineWidth || (fineWidth > 0 && oldGrain !== settings.wetFineGrain) || (settings.wetRoadGlow > 0) !== oldRoadGlow) {
        surfaces.resetColourHistory();
        accumulate.reset();
      }
    },
    keepSceneSamples(samples) {
      if (disposed) return;
      keptSamples.clear();
      keptSamples.add(targets.scene.samples);
      for (const count of samples) keptSamples.add(clampSamples(count));
      if (!keepAllSpares) for (const [count, target] of spareSceneTargets) {
        if (!keptSamples.has(count)) { target.dispose(); spareSceneTargets.delete(count); }
      }
    },
    warmSwitches(scene, camera) {
      if (disposed || compiling || !grid) return;
      const current = grid;
      const hdr = shared.hdr.value, graded = shared.graded.value, gradeDone = grade.done.value;
      saveRendererState();
      try {
        for (const samples of keptSamples) {
          // The current count's target too (the next frame clears it before drawing): an object out of view now may
          // come into view at the other count and be back at this one only after a step up.
          let target = samples === targets.scene.samples ? targets.scene : spareSceneTargets.get(samples);
          if (!target) spareSceneTargets.set(samples, target = createSceneTarget(samples));
          target.setSize(current.sceneWidth, current.sceneHeight);
          renderer.setRenderTarget(target);
          renderer.autoClear = true;
          // Everything in the scene, not only what this camera sees: an object that comes into view later meets
          // each sample count's pipeline already built. Culling is put back at once.
          unculled.length = 0;
          scene.traverseVisible(object => { if (object.frustumCulled) { object.frustumCulled = false; unculled.push(object); } });
          try { renderer.render(scene, camera); }
          finally { for (const object of unculled) object.frustumCulled = true; unculled.length = 0; }
          renderer.autoClear = false;
        }
        // The handoffs read the resolved scene, as the composite does in a frame.
        shared.hdr.value = shared.resolvedColor.value;
        if (gi.stage.enabled) {
          if (!surfaces.warmOtherComposite(frame)) { grade.done.value = false; grade.stage.render(frame); }
          // The radiance chain runs only at night: drawn now, a step back up at nightfall after a daytime resize
          // finds its targets made. The composite reads it only at night, after the night's own chain has run.
          gi.warmRadiance(frame);
        } else {
          // The disabled GI stage's preparation: its radiance chain and composite, without the handoff.
          gi.stage.prepare?.(frame);
          surfaces.warmOtherComposite(frame);
        }
      } finally {
        shared.hdr.value = hdr; shared.graded.value = graded; grade.done.value = gradeDone;
        restoreRendererState();
      }
    },
    options: () => ({ ...settings }),
    get roadReliefStrength() { return settings.roadRelief; },
    get wetPaintActive() { return settings.wetPaint > 0 && settings.wetWaves > 0 && settings.wetGround > 0; },
    get wetFineWidth() { return resolveWetFineWidth(settings); },
    get carTailReflect() { return settings.carTailReflect; },
    get carWheelFinish() { return settings.carWheelFinish; },
    get carFxPaint() { return settings.carFxPaint; },
    get carFxSpray() { return settings.carFxSpray; },
    setDebugView(view) {
      const index = PIXEL_ART_DEBUG_VIEWS.indexOf(view);
      if (index < 0 || disposed) return;
      debugIndex = index;
      debug.view.value = index;
      debug.stage.enabled = index > 0;
    },
    debugView: () => PIXEL_ART_DEBUG_VIEWS[debugIndex]!,
    insertStage(stage, after) {
      const at = stages.findIndex(existing => existing.name === after);
      if (at < 0) throw new Error(`Unknown pixel-art stage "${after}".`);
      stages.splice(at + 1, 0, stage);
      if (grid) stage.setSize(grid);
    },
    stageNames: () => stages.map(stage => stage.name),
    grid: () => grid,
    setWetness: (wetness, rain) => {
      surfaces.setWetness(wetness, rain);
      cars.setWetness(wetness, rain);
      roadWetness = Number.isFinite(wetness) ? THREE.MathUtils.clamp(wetness, 0, 1) : 1;
      updateRoadColour();
    },
    setGiFill: value => gi.setFill(value),
    setGiFade: value => gi.setFade(value),
    setAtmosphere: (sun, toward, away, glow) => atmosphere.setSky(sun, toward, away, glow),
    setDaylight: daylight => finishLight.setDaylight(daylight),
    setNight: value => {
      const next = Number.isFinite(value) ? THREE.MathUtils.clamp(value, 0, 1) : 0;
      gi.setNight(next);
      atmosphere.setNight(next);
      surfaces.setNight(next);
      cars.setNight(next);
      // The grade's uniforms only (the surfaces' lamp flecks above): nothing else in applySettings depends on the night.
      if (Math.abs(next - night) < 1e-3) return;
      night = next;
      updateRoadColour();
      const radians = Math.PI / 180, lerp = THREE.MathUtils.lerp;
      grade.uniforms.darkChroma.value.x = lerp(settings.darkChromaCompression, settings.nightDarkChromaCompression, night);
      grade.uniforms.shadowDrive.value.x = lerp(settings.shadowHue, settings.nightShadowHue, night) * radians;
      grade.uniforms.chromaGain.value = lerp(settings.chroma, settings.nightChroma, night);
      grade.uniforms.gradeSkyChroma.value = lerp(1, settings.nightChroma, night);
      grade.uniforms.gradeContrast.value.x = Math.max(0, lerp(settings.contrast, settings.nightContrast, night));
      grade.uniforms.gradeContrast.value.z = Math.max(0, lerp(settings.contrastLight, settings.nightContrastLight, night));
      grade.uniforms.lightChroma.value.x = lerp(settings.lightChromaCompression, settings.nightLightChromaCompression, night);
      grade.uniforms.gradeFloor.value = Math.max(0, lerp(settings.floor, settings.nightFloor, night));
      grade.uniforms.gradeFoliage.value.set(.3 * night, .5 * night, THREE.MathUtils.clamp(settings.nightFoliageOlive, 0, 1) * night);
      grade.uniforms.gradeCarContrast.value = lerp(.5, THREE.MathUtils.clamp(settings.nightCarContrast, 0, 1), night);
    },
    setMovers: objects => surfaces.setMovers(objects),
    resetHistory: () => { surfaces.resetHistory(); accumulate.reset(); },
    setPoolLights: lights => surfaces.setPoolLights(lights),
    setGroundEmitters: (emitters, count) => surfaces.setGroundEmitters(emitters, count),
    setGroundAmbient: irradiance => surfaces.setGroundAmbient(irradiance),
    setHazards: (hazards, count) => surfaces.setHazards(hazards, count),
    setMoverColour: (slot, hex) => cars.setMoverColour(slot, hex),
    moverBounds: () => surfaces.moverBounds(),
    scrollStep: () => surfaces.scrollStep(),
    benchStages(iterations, perStage) {
      if (disposed || !grid || !hasLast) return null;
      const n = Math.max(1, Math.floor(iterations));
      const saved = renderer.getRenderTarget();
      const gl = renderer.getContext();
      const pixel = new Uint8Array(4);
      const active = stages.filter(stage => stage.enabled);
      // Each run ends with the upscale to the canvas and a 1-px read of it,
      // which waits for every command before it.
      const run = (count: number) => {
        shared.hdr.value = shared.resolvedColor.value;
        shared.image.value = targets.images[imageIndex]!.texture;
        for (const stage of stages) stage.beginFrame?.(frame);
        renderStages(active, count);
        renderer.setRenderTarget(null);
        renderer.setViewport(0, 0, grid!.outputWidth, grid!.outputHeight);
        draw(upscale.material, null);
      };
      const time = (count: number) => {
        run(count); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        const t0 = performance.now();
        for (let i = 0; i < n; i++) run(count);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return (performance.now() - t0) / n;
      };
      const out: Record<string, number> = {};
      try {
        out.all = time(active.length);
        if (perStage) {
          // Prefix timing: each stage's cost is the chain up to it minus the chain before it.
          let before = time(0);
          out.upscale = before;
          for (let k = 0; k < active.length; k++) {
            const t = time(k + 1);
            out[active[k]!.name] = t - before;
            before = t;
          }
        }
      } finally {
        renderer.setRenderTarget(saved);
      }
      return out;
    },
    inspectViews(views) {
      if (disposed || !grid) return null;
      const { artWidth: width, artHeight: height } = grid;
      const out: Record<string, Uint8Array> = {};
      const saved = renderer.getRenderTarget();
      const savedView = debug.view.value;
      const rows = new Uint8Array(width * height * 4);
      try {
        // A capture can request the otherwise unused colour, peak and
        // material coverage after a direct frame. Replay its exact tiles.
        if (deferredResolve) {
          const auto = renderer.autoClear;
          renderer.autoClear = false;
          cells = deferredCells;
          try { resolve.stage.render(frame); } finally { cells = null; renderer.autoClear = auto; }
          deferredResolve = false;
        }
        for (const name of views) {
          const index = PIXEL_ART_DEBUG_VIEWS.indexOf(name);
          if (index < 0) continue;
          debug.view.value = index;
          debug.prepare();
          draw(debug.material, debug.target);
          renderer.readRenderTargetPixels(debug.target, 0, 0, width, height, rows);
          const image = new Uint8Array(width * height * 4);
          for (let y = 0; y < height; y++) image.set(rows.subarray((height - 1 - y) * width * 4, (height - y) * width * 4), y * width * 4);
          out[name] = image;
        }
      } finally {
        debug.view.value = savedView;
        renderer.setRenderTarget(saved);
      }
      return { width, height, views: out };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const stage of stages) stage.dispose();
      debug.stage.dispose();
      lut.material.dispose();
      upscale.material.dispose();
      disposeSpareSceneTargets();
      targets.scene.dispose();
      for (const target of [targets.resolved, targets.normals, targets.graded, ...targets.images, targets.lut]) target.dispose();
      palette.colors.dispose(); palette.lab.dispose(); palette.ramps.dispose();
      compileGeometry.dispose();
      tileGeometry.dispose();
      quad.dispose();
    },
  };

  if (layer) return pass;
  const initialView = debugViewFromLocation();
  if (initialView) pass.setDebugView(initialView);
  if (searchParam('pixelUpscale') === 'nearest') pass.configure({ upscaleSoftness: 0 });
  if (searchParam('pixelPalette') === 'lock') pass.configure({ paletteLock: 1, cleanup: 1, temporalAccumulate: 1, bandStrength: 0.3 });
  if (searchParam('pixelLinework') !== null) pass.configure(lineworkOptionsFromQuery(window.location.search));
  if (searchParam('pixelSurfaces') !== null || searchParam('pixelGround') !== null) pass.configure(surfaceOptionsFromQuery(window.location.search));
  if (searchParam('pixelCars') !== null) pass.configure(carOptionsFromQuery(window.location.search));
  registerDebugHandle(pass);
  return pass;
}

/** The grade implements Three's Neutral, ACES and AgX curves; others map to Neutral. */
function pipelineToneMapping(toneMapping: THREE.ToneMapping): PixelArtToneMapping {
  if (toneMapping === THREE.NoToneMapping || toneMapping === THREE.LinearToneMapping) return 'none';
  if (toneMapping === THREE.ACESFilmicToneMapping) return 'aces';
  if (toneMapping === THREE.AgXToneMapping) return 'agx';
  return 'neutral';
}

function searchParam(name: string): string | null {
  try { return new URLSearchParams(window.location.search).get(name); } catch { return null; }
}

function debugViewFromLocation(): PixelArtDebugView | null {
  const view = searchParam('pixelDebug');
  return PIXEL_ART_DEBUG_VIEWS.find(candidate => candidate === view) ?? null;
}

/**
 * Inspection hook: window.__soraPixelArt.setDebugView('depth'), .configure({...}),
 * .options(), .grid(). At load time, ?pixelDebug=<view> selects a view,
 * ?pixelUpscale=nearest replaces the sharp-bilinear upscale (palette checks),
 * ?pixelLinework=off|<stage list> selects linework stages,
 * ?pixelSurfaces=off|field,wet,temporal the surface stages,
 * ?pixelGround=off|dashes,flecks,columns,dry,glints the ground stage's parts and
 * ?pixelCars=off|mask,paint,lines the car stages (A/B captures).
 * ?pixelBench=msaa retains alternate scene targets for paired MSAA timings.
 */
function registerDebugHandle(pass: PixelArtPass) {
  if (typeof window === 'undefined') return;
  (window as unknown as { __soraPixelArt?: unknown }).__soraPixelArt = {
    views: PIXEL_ART_DEBUG_VIEWS,
    setDebugView: pass.setDebugView, debugView: pass.debugView,
    configure: pass.configure, options: pass.options, setGiFade: pass.setGiFade,
    stageNames: pass.stageNames, grid: pass.grid, resetHistory: pass.resetHistory, moverBounds: pass.moverBounds,
    inspectViews: pass.inspectViews, scrollStep: pass.scrollStep, benchStages: pass.benchStages,
  };
}

import * as THREE from 'three';
import { cloudSunlight, fillSkyLut, SKY_HOLD, SKY_LUT, type RealLightFrame, type Rgb } from './light-moods';
import { CAPTURED_SKY } from './captured-sky';
import { PASS_SUN } from './sunrise';
import { CLOUD_LUT, SKY_GLSL } from './light-sky-glsl';

/**
 * The real picture's sky (round 26, LIGHT): one radiance function, drawn three ways from the same numbers so what is
 * seen agrees with what lights and reflects:
 *
 * 1. a 768 HDR cube drawn straight from the radiance function (`background`, ours: three converts an equirect background
 *    into a cube once per texture and never again, so a rebuilt equirect would never reach the screen): the scene's
 *    visible background and what the local cube probe (reflections.ts) captures for the sky;
 * 2. a PMREM filtered from a 256 copy of the same function without the sun's disc (the shadow-casting key already carries the sun's direct
 *    light): the scene environment (image-based light on every material, the car paint's and glass's sky, and the
 *    pipeline's fallback where screen-space reflections miss);
 * 3. (clear nights) the stars and the moon are left to a later overlay; overcast and rainy skies need none.
 *
 * Both are rebuilt only when what is seen changes by a visible step (REBUILD_STEP of the sky's own radiance, the light's
 * direction only where a clear sky shows it), and on a moving clock (Tokyo's chapter dawn) at most every REBUILD_GAP
 * seconds unless the step is large: six 768 faces, six 256 faces and a 256 PMREM, spread over
 * frames during a race (`update`). Every object is kept and reused.
 */
const CUBE = 768;
/** The environment's source cube: the PMREM keeps the 256 size the pipeline's reflections were tuned on (a quarter the filtering). */
const ENV_CUBE = 256;
/** A 256 KiB repeating lattice for all cloud layers. Hardware interpolation provides
 * continuous, deterministic density between neighbouring voxels, including at the seam. */
function cloudNoise(): THREE.Data3DTexture {
  const side = 64;
  const data = new Uint8Array(side ** 3);
  let seed = 198609;
  for (let i = 0; i < data.length; i++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    data[i] = seed >>> 24;
  }
  const texture = new THREE.Data3DTexture(data, side, side, side);
  texture.name = 'Cloud density lattice';
  texture.format = THREE.RedFormat;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

/** A visible step of the sky's radiance (relative), a large one, and the least time between rebuilds for a small one. */
const REBUILD_STEP = 0.04, REBUILD_LARGE = 0.15, REBUILD_GAP = 0.75;
/** The lookup's rows a spread rebuild computes per frame (about a quarter of the 2-3 ms the whole lookup takes). */
const SPREAD_ROWS = 8;
/** The sun's disc as drawn by default (RealSky.sunCap): 40 is white through any exposure the moods use, a tight glare. */
export const SUN_CAP = 40;
/** The lookup row of the haze's upper half: (12 / 31)^2 x 90 degrees, about 13.5 degrees up. */
const HAZE_ROW = 12;
/**
 * The sun's light at the top of the air in the sky lookup's scale, per unit of its gain: the day's key (2.6) over its
 * gain (10). A cloud layer takes this times the air's transmittance to its height (cloudSunlight), so the sky's own
 * light and a cloud's agree at every hour (at dusk the gain carries the camera's four stops).
 */
const CLOUD_SUN = 0.26;
/** A cloud's albedo (its lit side's radiance is the light on it x this / pi). */
const CLOUD_ALBEDO = 0.85;
/** The cloud layers' heights (m): cumulus, altocumulus, cirrus (light-sky-glsl.ts). */
const LAYER_HEIGHTS = [1500, 4500, 10000] as const;

/**
 * The rose and gold bank in the mock-ups fills the breaks in the middle cloud layer while the sun is
 * low. Ease it out as the sun sinks below the blue hour or climbs into day. The solid deck closes
 * over it at the same cloud cover as the other layers (light-sky-glsl.ts, deckShare).
 */
function afterglowShare(frame: RealLightFrame, broken: number): number {
  if (frame.moon || !frame.skyGain || broken <= 0) return 0;
  const { smoothstep, degToRad } = THREE.MathUtils;
  return smoothstep(frame.skyElevation, degToRad(-7), degToRad(-4)) * (1 - smoothstep(frame.skyElevation, degToRad(5.5), degToRad(10)))
    * smoothstep(frame.alto, .05, .22) * (1 - smoothstep(frame.cloud, .5, .95));
}

// Air under the lit cloud layer takes the same rose and violet as the bank. The warmest rays look toward the sun.
const HAZE_ROSE = [1.43, .84, 1.01], HAZE_VIOLET = [1.01, .90, 1.64];

/**
 * The drawn-state entries: the light's direction (3), the clear sky's gain, the deck (3), the glow (3), the sun's disc,
 * its cap, the broken switch, then the altocumulus, the cirrus, the rain under the deck and the night's deck, the
 * graduated filter's hold and the altocumulus kept toward the horizon, the sunrise's grade and the rain by day's deck
 * held (pass 5), then the valley (+1 Nikkō, -1 Hakone) and cloud bearing.
 */
const STATE = 23;

/** Shift the cloud field for each route. Keep it fixed across camera changes. */
function cloudBearing(route?: string): number {
  switch (route) {
    case 'kyoto-1986': return .34;
    case 'aizu-wakamatsu-1986': return -.22;
    case 'irohazaka-1986': return .16;
    case 'nara-1986': return -.43;
    default: return 0;
  }
}
/** Separate the colour of a graduated filter from its change in brightness. */
function skyTint(r: number, g: number, b: number, gain = 1) {
  const scale = gain / (.2126 * r + .7152 * g + .0722 * b);
  return [r * scale, g * scale, b * scale];
}

// The filter ramps up from one degree above the horizon to eighteen.
// Preserve luminance across the warm horizon and the cooler upper sky.
const HOLD_FROM = .018, HOLD_TO = .31, HOLD_SATURATION = -.035;
const HOLD_TINT = skyTint(.98, 1, 1.055);
const HOLD_BAND = .8, HOLD_BAND_TINT = skyTint(1.08, .99, .90);
// A small lift keeps indirect light in the underside of the dawn clouds.
const GRADE_TINT = skyTint(1, .99, 1.02, 1.079);
/** The low layers' wind (m/s along WIND) at drift 1; the high layers' at twice it (light-sky-glsl.ts skyDrift). */
const WIND = [0.8, 0.6] as const;
/**
 * A drift redraw's steps, one a frame: [cube face, first row, last row] (rows as shares of the face from the bottom of its
 * viewport: the side faces' world up is up in the WebGL cube camera). Each about half a face. The sky only: the -Y face
 * and the side faces below 0.44 (under -4.9 degrees at their corners) are land, which the drift does not move.
 */
const DRIFT_STRIPS: readonly (readonly [number, number, number])[] = [
  [2, 0, 0.5], [2, 0.5, 1], [0, 0.44, 1], [1, 0.44, 1], [4, 0.44, 1], [5, 0.44, 1],
];
/** The whole cube in half faces (the first drift redraw after a new state, whose hidden cube holds the old land). */
const WHOLE_STRIPS: readonly (readonly [number, number, number])[] = [0, 1, 2, 3, 4, 5].flatMap(face =>
  [[face, 0, 0.5], [face, 0.5, 1]] as const);
/**
 * A spread rebuild's cross-fade (round 27 pass 4): frames over which the seen sky and the light it gives go from the last
 * state to the new one (a weather change swapped a step of 7-30 sRGB levels into one frame). Under a rebuild's own 13
 * frames, so a fade has ended before the next swap and each frame moves a twelfth of a step.
 */
export const SKY_FADE_FRAMES = 12;


/** three's PMREM internals the Gaussian prefilter uses (three r0.186's PMREMGenerator). */
interface PmremInternals {
  _applyPMREM?: (target: THREE.WebGLRenderTarget) => void;
  _blur?: (target: THREE.WebGLRenderTarget, lodIn: number, lodOut: number, sigma: number) => void;
  _lodMeshes?: readonly unknown[]; _sizeLods?: readonly number[]; _lodMax?: number; _renderer?: THREE.WebGLRenderer;
}
/** three's least PMREM level (2^4 texels) and the blur of its extra rough levels (radians; r0.15x's chain). */
const PMREM_LOD_MIN = 4;
const PMREM_EXTRA_SIGMA = [0.125, 0.215, 0.35, 0.446, 0.526, 0.582] as const;

/**
 * The sky's PMREM prefiltered by three's Gaussian chain (each level the last one blurred by two passes of 20 samples, the
 * blur the materials' roughness-to-level mapping was made for) in place of its GGX importance sampling (256 samples a
 * texel and a copy pass per level: 25-35 ms a rebuild on the M1 here, a dropped frame every rebuild of a dawn). A smooth
 * sky loses nothing to it. Left as three made it (false) when its internals are not the ones expected.
 */
export function gaussianPrefilter(pmrem: THREE.PMREMGenerator): boolean {
  const p = pmrem as unknown as PmremInternals;
  if (typeof p._applyPMREM !== 'function' || typeof p._blur !== 'function') return false;
  p._applyPMREM = function (this: PmremInternals, target: THREE.WebGLRenderTarget): void {
    const renderer = this._renderer!, lodMax = this._lodMax!, sizes = this._sizeLods!, n = this._lodMeshes!.length;
    const sigma = (i: number) => i === 0 ? 0
      : i > lodMax - PMREM_LOD_MIN ? PMREM_EXTRA_SIGMA[Math.min(i - lodMax + PMREM_LOD_MIN - 1, PMREM_EXTRA_SIGMA.length - 1)]!
      : 1 / sizes[i]!;
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    try {
      for (let i = 1; i < n; i++) this._blur!(target, i - 1, i, Math.sqrt(Math.max(sigma(i) ** 2 - sigma(i - 1) ** 2, 0)));
    } finally {
      renderer.autoClear = autoClear;
    }
  };
  return true;
}

export class RealSky {
  private lutData = new Float32Array(SKY_LUT.width * SKY_LUT.height * 4);
  /** A spread rebuild's lookup, filled a few rows a frame, then swapped with `lutData`. */
  private lutNext = new Float32Array(SKY_LUT.width * SKY_LUT.height * 4);
  private readonly lutHalf = new Uint16Array(SKY_LUT.width * SKY_LUT.height * 4);
  private readonly lut = new THREE.DataTexture(this.lutHalf, SKY_LUT.width, SKY_LUT.height, THREE.RGBAFormat, THREE.HalfFloatType);
  readonly uniforms = {
    skyPhotograph: { value: null as THREE.Texture | null },
    skyCapture: { value: 0 },
    skyVolume: { value: cloudNoise() },
    skyDisc: { value: new THREE.Vector3() },
    skyBearing: { value: 0 },
    skyValley: { value: new THREE.Vector2() },
    skyLut: { value: this.lut as THREE.Texture },
    skyLight: { value: new THREE.Vector3(0, 1, 0) },
    skyGain: { value: 0 },
    skyOvercast: { value: new THREE.Vector3() },
    skyCityGlow: { value: new THREE.Vector3() },
    skyCloud: { value: 1 },
    skySun: { value: new THREE.Vector3() },
    skyGround: { value: new THREE.Vector3() },
    skyBroken: { value: 1 },
    skyLayers: { value: new THREE.Vector4() },
    skySunLow: { value: new THREE.Vector3() },
    skySunMid: { value: new THREE.Vector3() },
    skySunHigh: { value: new THREE.Vector3() },
    skyDrift: { value: new THREE.Vector4() },
    skyCloudLut: { value: null as THREE.Texture | null },
    skyCloudSun: { value: new THREE.Vector2() },
    skyThin: { value: 1 },
    skyGlowShare: { value: 0 },
    /** The graduated filter's hold (stops; the background's draws only: the environment's light is the sky's own). */
    skyHold: { value: 0 },
    /** The hold's colour at least this share without its stops (`RealLightFrame.skyGrade`; the background's draws only). */
    skyGrade: { value: 0 },
    /** The grad's stops without its colour (`RealLightFrame.deckHold`: rain by day; the background's draws only). */
    skyDeck: { value: 0 },
  };
  /** The sun's light on a cloud by its own sun's elevation, per layer (CLOUD_LUT; fixed: made once). */
  private readonly cloudLut: THREE.DataTexture;
  /**
   * The graduated filter's hold on the visible sky (stops, `RealLightFrame.skyHold`): set before `update`, drawn with the
   * background from its next rebuild.
   */
  hold = 0;
  /** The grad's neutral stops (`RealLightFrame.deckHold`): set before `update`, drawn as the hold is. */
  deck = 0;
  /** The hold drawn into the background cubes (the last accepted state's). */
  private drawnHold = 0;
  /** The neutral stops drawn into the background cubes (the last accepted state's). */
  private drawnDeck = 0;
  /** The grade drawn into the background cubes (`RealLightFrame.skyGrade`, the last accepted state's). */
  private drawnGrade = 0;
  /** Afterglow at the accepted light direction. Kept fixed across the faces of a spread rebuild. */
  private drawnGlow = 0;
  /**
   * The visible background (and the probe's sky), the one a spread rebuild draws into, and the last state's while the
   * new one fades in over it: the rebuild's cube is swapped in when it ends, with the environment filtered in the same
   * frame, and both fade in from the last state together (`fadeMesh`, `blendEnvironment`).
   */
  private readonly cubes = [0, 1, 2].map(() => {
    const cube = new THREE.WebGLCubeRenderTarget(CUBE, { type: THREE.HalfFloatType, generateMipmaps: false,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    cube.texture.name = 'Real sky background (cube)'; cube.texture.colorSpace = THREE.LinearSRGBColorSpace;
    return cube;
  });
  private front = 0;
  /** The cube rebuilds and drift redraws draw into (never the seen one, nor the one fading out). */
  private back = 1;
  /** The cube fading out over the seen one (-1: none) and the fade's share of the new state (1: done). */
  private fadeFrom = -1;
  private fadeShare = 1;
  /** Whether the environment fades with the background (not when only the hold moved: the environment never reads it). */
  private fadeEnvironment = true;
  private readonly environmentSource = new THREE.WebGLCubeRenderTarget(ENV_CUBE, { type: THREE.HalfFloatType,
    generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  /** The environment the scene is lit by (a blend of the two filtered ones while a rebuild fades in). */
  private environmentTarget: THREE.WebGLRenderTarget | null = null;
  /** The filtered environments: the last state's and the new one's (`filtered`, the newest). */
  private readonly filteredTargets: (THREE.WebGLRenderTarget | null)[] = [null, null];
  private filtered = 0;
  /**
   * The last state's sky over the new one while a rebuild fades in (the race's scene: a box at the far plane, depth
   * tested, so only the open sky takes it; the reflection probe's cube camera sees it too). Hidden otherwise.
   */
  readonly fadeMesh: THREE.Mesh;
  private readonly fadeUniforms = { fadeFrom: { value: null as THREE.Texture | null }, fadeShare: { value: 0 }, fadeIntensity: { value: 1 } };
  /** The environments' blend: a triangle over the target, the two filtered environments texel for texel. */
  private readonly blendScene = new THREE.Scene();
  private readonly blendCamera = new THREE.OrthographicCamera();
  private readonly blendUniforms = { blendFrom: { value: null as THREE.Texture | null }, blendTo: { value: null as THREE.Texture | null }, blendShare: { value: 1 } };
  private blendReady = false;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly scene = new THREE.Scene();
  private readonly cubeCamera: THREE.CubeCamera;
  private readonly environmentCamera: THREE.CubeCamera;
  private readonly material: THREE.ShaderMaterial;
  private lutElevation = NaN;
  /** The last drawn state (what is seen, or a spread rebuild's goal): rebuild when it moves by a visible step. */
  private readonly drawn = new Float32Array(STATE).fill(NaN);
  private readonly next = new Float32Array(STATE);
  private lastBuild = -Infinity;
  /** A rebuild in progress (null: none): its step, the lookup row it has reached, the light's elevation, the sun's disc. */
  /** (`holdOnly`: only the graduated filter's hold moved: the background redrawn, the environment kept, round 27 pass 4.) */
  private build: { stage: number; row: number; elevation: number; sun: number; face: number; holdOnly: boolean } | null = null;
  /** A whole draw queued for `render` (the sun's disc it draws; NaN: none). */
  private whole = NaN;
  /** The frame a spread rebuild started from (the far ground is set again from it once its lookup is complete). */
  private groundFrame: RealLightFrame | null = null;
  /** The next rebuild is drawn at once (the first, and after a restored context). */
  private immediate = true;
  /** Rebuilds so far (inspection). */
  generations = 0;
  /**
   * The sun's disc as drawn (scene-linear, before exposure; 0: its physical 1.2e5 x the sky beside it). The pipeline's
   * bloom is a lens glare for lamps: fed the physical disc its wide lobe spread a white veil over a third of the frame
   * (arcade 2 by day). A sensor clips the disc to white long before that; capped, the glare stays tight round the sun.
   */
  sunCap = SUN_CAP;
  /** On the pass the disc and rays emerge above the eastern saddle. */
  saddle = false;
  /** Borrowed from the world. A late HDR load invalidates the visible
   * background and the prefiltered reflection cubemap together. */
  capture: THREE.Texture | null = null;
  /** The moonlit spa valley at Hakone. */
  spa = false;
  route?: string;
  /** Broken cloud below half cover (1), or the even blend toward the deck (0; A/B). */
  broken = 1;
  /** The race's clock (s): the clouds' drift is drawn for it. */
  clock = 0;
  /** The low clouds' wind (m/s; the high ones' twice it): 0 holds the sky still (no redraws for it). */
  drift = 0;
  /** The camera's ground position (m, world x and z): the clouds are drawn for it (they pass overhead as it moves). */
  readonly origin = new THREE.Vector2();
  /** A drift redraw under way: the hidden cube's next face, the clock and the place it is drawn for (face -1: none). */
  private readonly drifting = { face: -1, clock: 0, x: 0, z: 0 };
  /** The sun's disc, the clock and the place the visible cube was last drawn with; whether the sky shows any cloud. */
  private drawnSun = 0;
  private drawnClock = NaN;
  private readonly drawnOrigin = new THREE.Vector2(NaN, NaN);
  private cloudy = false;
  /** Whether the seen and the hidden cube were drawn whole for the current state (the hidden one: its land too). */
  private frontWhole = false;
  private hiddenWhole = false;
  /**
   * A restored WebGL context keeps the cubes' and the environment's targets but not what was drawn into them (three
   * re-creates them empty): forget the drawn state and any spread rebuild, so the next update draws them all at once.
   */
  private readonly restored = () => {
    this.drawn.fill(NaN); this.lutElevation = NaN; this.lut.needsUpdate = true; this.build = null; this.whole = NaN; this.immediate = true;
    this.endFade(); this.blendReady = false;
  };
  /** A finished spread rebuild fades in over SKY_FADE_FRAMES (true), or is swapped in at once (false; A/B). */
  fade = true;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    renderer.domElement.addEventListener?.('webglcontextrestored', this.restored);
    this.lut.name = 'Real sky scatter'; this.lut.colorSpace = THREE.NoColorSpace;
    this.lut.minFilter = this.lut.magFilter = THREE.LinearFilter;
    this.lut.wrapS = this.lut.wrapT = THREE.ClampToEdgeWrapping;
    const cloud = new Uint16Array(CLOUD_LUT.width * 3 * 4);
    LAYER_HEIGHTS.forEach((height, row) => {
      for (let i = 0; i < CLOUD_LUT.width; i++) {
        const t = cloudSunlight(CLOUD_LUT.from + (CLOUD_LUT.to - CLOUD_LUT.from) * i / (CLOUD_LUT.width - 1), height);
        const o = (row * CLOUD_LUT.width + i) * 4;
        for (let c = 0; c < 3; c++) cloud[o + c] = THREE.DataUtils.toHalfFloat(t[c]!);
        cloud[o + 3] = THREE.DataUtils.toHalfFloat(1);
      }
    });
    this.cloudLut = new THREE.DataTexture(cloud, CLOUD_LUT.width, 3, THREE.RGBAFormat, THREE.HalfFloatType);
    this.cloudLut.name = 'Real sky cloud sunlight'; this.cloudLut.colorSpace = THREE.NoColorSpace;
    this.cloudLut.minFilter = this.cloudLut.magFilter = THREE.LinearFilter;
    this.cloudLut.wrapS = this.cloudLut.wrapT = THREE.ClampToEdgeWrapping;
    this.cloudLut.needsUpdate = true;
    this.uniforms.skyCloudLut.value = this.cloudLut;
    this.material = new THREE.ShaderMaterial({
      name: 'Real sky cube', uniforms: this.uniforms, side: THREE.BackSide,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `${SKY_GLSL}
${CAPTURED_SKY}
varying vec3 vDir;
uniform float skyHold, skyGrade, skyDeck;
void main() {
  vec3 dir = normalize(vDir), c = realSky(dir);
  // The graduated filter (the background's draws only): the sky held back above the horizon band, its colour kept.
  // The upper sky stays cool. The low orange band is visible in the road's reflection too.
  float g = smoothstep(${HOLD_FROM.toFixed(3)}, ${HOLD_TO.toFixed(3)}, dir.y), share = max(clamp(skyHold / ${SKY_HOLD.toFixed(3)}, 0., 1.), skyGrade);
  float y = dot(c, vec3(.2126, .7152, .0722));
  c = max(mix(vec3(y), c, 1. + ${HOLD_SATURATION.toFixed(3)} * share), 0.) * mix(vec3(1.), vec3(${HOLD_TINT.map(c => c.toFixed(4)).join(', ')}), g * share)
    * mix(vec3(1.), vec3(${HOLD_BAND_TINT.map(c => c.toFixed(4)).join(', ')}), (1. - g) * share * step(-.02, dir.y))
    * mix(vec3(1.), vec3(${GRADE_TINT.map(c => c.toFixed(4)).join(', ')}), g * skyGrade);
  // The band toward the set sun held too (HOLD_BAND stops), so it reads orange rather than cream under the street's exposure.
  float sunward = (1. - g) * share * step(-.02, dir.y) * max(dot(normalize(dir.xz + 1e-5), normalize(skyLight.xz + 1e-5)), 0.);
  // A raining deck by day held as a grey grad (skyDeck), its bright band low kept.
  c *= exp2(-(skyHold + skyDeck) * g - ${HOLD_BAND.toFixed(3)} * sunward);
  gl_FragColor = vec4(skyExposure(dir,c), 1.);
}`,
      depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, fog: false,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), this.material);
    box.frustumCulled = false;
    this.scene.add(box);
    this.fadeMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({
      name: 'Real sky cross-fade', uniforms: this.fadeUniforms, side: THREE.BackSide,
      // three's background box: centred on whichever camera draws it, its depth at the far plane.
      vertexShader: 'varying vec3 vFadeDir; void main() { vFadeDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w; }',
      fragmentShader: 'uniform samplerCube fadeFrom; uniform float fadeShare, fadeIntensity; varying vec3 vFadeDir;\n'
        + 'void main() { gl_FragColor = vec4(textureCube(fadeFrom, vFadeDir).rgb * fadeIntensity, 1. - fadeShare); }',
      depthTest: true, depthWrite: false, transparent: true, fog: false, toneMapped: false,
      // Over the new sky by the last state's share, the target's alpha kept.
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    }));
    this.fadeMesh.name = 'Real sky cross-fade'; this.fadeMesh.frustumCulled = false; this.fadeMesh.visible = false;
    // First of the scene's transparent draws (the halos, rain and stars over it).
    this.fadeMesh.renderOrder = -1e6;
    this.fadeMesh.onBeforeRender = (_renderer, scene, camera) => {
      this.fadeMesh.matrixWorld.copyPosition(camera.matrixWorld);
      this.fadeUniforms.fadeIntensity.value = scene.backgroundIntensity;
    };
    const blend = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      name: 'Real sky environment blend', uniforms: this.blendUniforms,
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'uniform sampler2D blendFrom, blendTo; uniform float blendShare;\n'
        + 'void main() { ivec2 p = ivec2(gl_FragCoord.xy); gl_FragColor = mix(texelFetch(blendFrom, p, 0), texelFetch(blendTo, p, 0), blendShare); }',
      depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, fog: false,
    }));
    blend.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    blend.frustumCulled = false;
    this.blendScene.add(blend);
    // Kept out of the scene graph: CubeCamera.update places its own faces when it has no parent.
    this.cubeCamera = new THREE.CubeCamera(0.1, 10, this.cubes[0]!);
    this.environmentCamera = new THREE.CubeCamera(0.1, 10, this.environmentSource);
    this.environmentSource.texture.colorSpace = THREE.LinearSRGBColorSpace;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    gaussianPrefilter(this.pmrem);
  }

  /** The visible background (and the probe's sky). */
  get background(): THREE.WebGLCubeRenderTarget { return this.cubes[this.front]!; }
  /** The filtered environment (null until the first update). */
  get environment(): THREE.Texture | null { return this.environmentTarget?.texture ?? null; }
  /** Whether a scene's background or environment is one of the sky's own (either cube, or the filtered environment). */
  owns(value: unknown): boolean {
    return value !== null && (this.cubes.some(cube => cube.texture === value) || value === this.environmentTarget?.texture);
  }
  /** True while a spread rebuild is under way (inspection). */
  get building(): boolean { return this.build !== null; }

  /**
   * This frame's sky from the mood frame and the key's direction: the CPU's share of a rebuild when what is seen changed
   * by a visible step (its GPU work is queued for `render`); returns true while a rebuild is queued or under way. `now`
   * (s) paces small steps on a moving clock. The first rebuild (and `force`) is drawn whole at the next `render`; one
   * during a race (Tokyo's chapter dawn, the weather's cloud, a late route's golden hours) is spread over frames (Codex
   * review #14: the lookup's 2-8 ms of CPU, twelve cube faces and the filter had landed in one race frame): the lookup
   * SPREAD_ROWS rows a frame here, then (`render`) the hidden background cube, the environment's source cube, the
   * filter and the swap.
   */
  update(frame: RealLightFrame, light: THREE.Vector3, sunVisible: number, force = false, now = performance.now() / 1000): boolean {
    const capture = this.saddle || this.spa ? this.capture : null;
    if (this.uniforms.skyPhotograph.value !== capture) {
      this.uniforms.skyPhotograph.value = capture;
      this.uniforms.skyCapture.value = capture ? 1 : 0;
      force = true;
    }
    if (this.build && !force) { this.advanceLookup(); return true; }
    // Cloud to drift: broken cloud under an open sky (a closed deck's slow banks are left still: the rain's night, the
    // dearest frame, pays nothing for them).
    this.cloudy = (frame.cloud > .005 || frame.alto > .005 || frame.cirrus > .005) && frame.cloud < .95;
    const n = this.next, clear = frame.skyGain * (1 - frame.cloud);
    // What is seen: the clear sky's gain and the light's direction where it shows, the deck, the glow, the sun's disc.
    const shown = clear > 0 || sunVisible > 0 ? 1 : 0;
    n[0] = light.x * shown; n[1] = light.y * shown; n[2] = light.z * shown; n[3] = clear;
    for (let c = 0; c < 3; c++) {
      n[4 + c] = frame.overcast[c]! * frame.cloud;
      n[7 + c] = frame.cityGlow[c]! * (1 + frame.cloud);
    }
    n[10] = frame.skyGain * sunVisible * (1 - frame.cloud); n[11] = this.sunCap; n[12] = this.broken;
    n[13] = frame.alto; n[14] = frame.cirrus; n[15] = frame.rain; n[16] = frame.night;
    n[17] = Math.max(this.hold, 0); n[18] = frame.altoHorizon; n[19] = frame.skyGrade; n[20] = Math.max(this.deck, 0);
    n[21] = Number(this.saddle) - Number(this.spa);
    n[22] = cloudBearing(this.route);
    // (A whole draw still queued takes the newer state whole too.)
    const atOnce = force || this.immediate || !this.environmentTarget || Number.isFinite(this.whole);
    let others = atOnce || this.drawn[11] !== n[11] || this.drawn[12] !== n[12] ? Infinity : 0, held = 0;
    for (let i = 0; i < STATE && others < Infinity; i++) {
      if (i === 11 || i === 12) continue;
      const a = this.drawn[i]!, b = n[i]!;
      // The direction in radians-ish (a hundredth is the visible step), the radiances relative, the cloud layers' covers
      // and shares absolute (a quarter is a large step).
      const d = i < 3 ? Math.abs(a - b) / .01 * REBUILD_STEP : i >= 13 ? Math.abs(a - b) / .25 * REBUILD_LARGE
        : Math.abs(a - b) / Math.max(Math.abs(b), Math.abs(a), 1e-6);
      const v = Number.isFinite(d) ? d : Infinity;
      if (i === 17 || i === 19 || i === 20) held = Math.max(held, v); else others = Math.max(others, v);
    }
    const step = Math.max(others, held);
    if (!(step >= REBUILD_LARGE || (step >= REBUILD_STEP && now - this.lastBuild >= REBUILD_GAP))) return this.pending;
    // Only the hold moved (the rest under a visible step): the background cube is drawn again and the environment kept,
    // which never reads the hold (round 27 pass 4: through dusk the hold's steps had each run the six environment faces
    // and the filter). The rest of the state stays as last drawn into the environment, for the next whole rebuild.
    const holdOnly = !(others >= REBUILD_STEP);
    if (holdOnly) { this.drawn[17] = n[17]!; this.drawn[19] = n[19]!; this.drawn[20] = n[20]!; } else this.drawn.set(n);
    this.lastBuild = now; this.drawnHold = n[17]!; this.drawnGrade = n[19]!; this.drawnDeck = n[20]!;
    const elevation = Math.asin(THREE.MathUtils.clamp(light.y, -1, 1));
    this.drawnGlow = afterglowShare(frame, this.broken);
    // The scatter lookup only where a clear sky or the sun shows it.
    const lookup = !holdOnly && shown && !(Math.abs(elevation - this.lutElevation) < .009);
    // The drawing's uniforms (only the cubes read them: the sky on screen is the drawn cube until the swap).
    const u = this.uniforms;
    u.skyLight.value.copy(light).normalize();
    u.skyDisc.value.copy(this.saddle ? PASS_SUN : u.skyLight.value);
    u.skyBearing.value = n[22]!;
    u.skyValley.value.set(Number(this.saddle), Number(this.spa));
    u.skyGain.value = shown ? frame.skyGain : 0;
    u.skyCloud.value = frame.cloud;
    u.skyBroken.value = this.broken > 0 ? 1 : 0;
    u.skyOvercast.value.fromArray(frame.overcast as unknown as number[]);
    u.skyCityGlow.value.fromArray(frame.cityGlow as unknown as number[]);
    // The cloud layers: the altocumulus field, the cirrus, rain's scud under the deck, the deck lit from below at night.
    u.skyLayers.value.set(frame.alto, frame.cirrus, frame.rain, frame.night);
    u.skyThin.value = frame.altoHorizon;
    // Each cloud's own sun (the lookup by its elevation there) under the sun; the moon's light the uniforms' below.
    u.skyCloudSun.value.set(frame.moon || !shown ? 0 : CLOUD_SUN * frame.skyGain * CLOUD_ALBEDO / Math.PI, elevation);
    // A white cloud's lit side at each layer's height: the sun's light after the air's slant to it (a sunset's red, then
    // the Earth's shadow), or the moon's (the key's own) at night, times a cloud's albedo over pi.
    LAYER_HEIGHTS.forEach((height, i) => {
      const target = i === 0 ? u.skySunLow.value : i === 1 ? u.skySunMid.value : u.skySunHigh.value;
      if (frame.moon) {
        const k = frame.keyIntensity * CLOUD_ALBEDO / Math.PI;
        target.set(frame.keyColour[0] * k, frame.keyColour[1] * k, frame.keyColour[2] * k);
        return;
      }
      const t = cloudSunlight(elevation, height), k = shown ? CLOUD_SUN * frame.skyGain * CLOUD_ALBEDO / Math.PI : 0;
      target.set(t[0] * k, t[1] * k, t[2] * k);
    });
    this.setDrift(this.clock);
    // The sun's disc: about 1.2e5 times the clear sky beside it by day, clipped (`sunCap`); kept under half-float range.
    // Drawn into the background only, after the environment is filtered without it.
    const disc = frame.skyGain * 600, sun = (this.sunCap > 0 ? Math.min(disc, this.sunCap) : disc) * sunVisible;
    if (atOnce) {
      // The CPU's share now; the cubes and the filter at the frame's GPU step (`render`).
      this.immediate = false; this.build = null;
      if (lookup) { fillSkyLut(this.lutData, elevation); this.lutElevation = elevation; this.upload(); }
      this.ground(frame);
      this.whole = sun;
      return true;
    }
    this.whole = NaN;
    this.build = { stage: lookup ? 0 : 1, row: 0, elevation, sun, face: 0, holdOnly };
    // The far ground below the horizon (from the lookup in use: a new lookup sets it again when it is complete).
    this.ground(frame);
    this.groundFrame = frame;
    this.advanceLookup();
    return true;
  }

  /** A spread rebuild's CPU step: SPREAD_ROWS more rows of the lookup (its GPU steps are `render`'s). */
  private advanceLookup(): void {
    const b = this.build;
    if (!b || b.stage !== 0) return;
    const to = Math.min(b.row + SPREAD_ROWS, SKY_LUT.height);
    fillSkyLut(this.lutNext, b.elevation, b.row, to);
    b.row = to;
    if (to < SKY_LUT.height) return;
    [this.lutData, this.lutNext] = [this.lutNext, this.lutData];
    this.lutElevation = b.elevation; this.upload();
    if (this.groundFrame) this.ground(this.groundFrame);
    b.stage = 1;
  }

  /** Whether `render` has GPU work queued (a whole draw, or a spread rebuild past its lookup). */
  get pending(): boolean { return Number.isFinite(this.whole) || (this.build !== null && this.build.stage > 0); }

  /**
   * The sky's GPU work for this frame (Codex review 3 #16): what `update` queued, drawn here, after the race's frame timer
   * has begun (`RealLighting.drawSky`, called by world.ts after the pass's `beginFrame`), so the quality ladder sees a
   * rebuild's cost. A whole draw (the first, a forced one, after a restored context) draws both cubes and the filter;
   * a spread rebuild one of its steps a frame: the hidden background cube a face a frame, the environment's source a
   * face a frame (each render pass of a cube here costs the frame about a millisecond, six in one frame 7 ms), then the
   * filter and the swap. Returns true when a rebuild finished this frame (the visible sky and its light changed).
   */
  render(): boolean {
    // The cross-fade's step for this frame, before anything new is swapped in.
    this.fadeStep();
    if (Number.isFinite(this.whole)) {
      const sun = this.whole;
      this.whole = NaN;
      this.endFade();
      this.drawCube(this.front, sun); this.drawEnvironmentSource(); this.filterEnvironment(); this.blendEnvironment(1);
      this.generations++;
      return true;
    }
    const b = this.build;
    if (!b) return this.driftStep();
    if (b.stage === 0) return false;
    if (b.stage === 1) {
      if (b.face === 0) this.beginCube(b.sun);
      this.setDrift(this.drawnClock, this.drawnOrigin.x, this.drawnOrigin.y);
      this.drawFace(this.back, b.face, 0, 1, b.sun);
      if (++b.face === 6) { b.stage = b.holdOnly ? 3 : 2; b.face = 0; }
      return false;
    }
    if (b.stage === 2) {
      this.setDrift(this.drawnClock, this.drawnOrigin.x, this.drawnOrigin.y);
      this.drawEnvironmentFace(b.face);
      if (++b.face === 6) b.stage = 3;
      return false;
    }
    // The swap waits for the last fade to end (its cube and environment are the ones fading out).
    if (this.fadeFrom >= 0) return false;
    this.fadeEnvironment = !b.holdOnly;
    if (this.fadeEnvironment) this.filterEnvironment();
    const old = this.front;
    this.front = this.back;
    if (this.fade) {
      // The last state's cube over the new one, fading out; rebuilds and redraws draw into the third.
      this.back = 3 - old - this.front;
      this.fadeFrom = old; this.fadeShare = 1 / SKY_FADE_FRAMES;
      this.fadeUniforms.fadeFrom.value = this.cubes[old]!.texture; this.fadeUniforms.fadeShare.value = this.fadeShare;
      this.fadeMesh.visible = true;
    } else this.back = old;
    if (this.fadeEnvironment) this.blendEnvironment(this.fadeShare);
    this.build = null; this.groundFrame = null;
    this.generations++;
    return true;
  }

  /** The cross-fade one frame on: the new state's share up a frame's worth, the environment blended to it. */
  private fadeStep(): void {
    if (this.fadeFrom < 0) return;
    this.fadeShare = Math.min(this.fadeShare + 1 / SKY_FADE_FRAMES, 1);
    if (this.fadeEnvironment) this.blendEnvironment(this.fadeShare);
    if (this.fadeShare >= 1) this.endFade();
    else this.fadeUniforms.fadeShare.value = this.fadeShare;
  }

  private endFade(): void {
    this.fadeFrom = -1; this.fadeShare = 1; this.fadeMesh.visible = false; this.fadeUniforms.fadeFrom.value = null;
  }

  /** Ends a fade at once (the real sky or rig switched off mid-fade): the new state seen and lighting, nothing over it. */
  stopFade(): void {
    if (this.fadeFrom < 0) return;
    this.endFade(); this.blendEnvironment(1);
  }

  /** True while a finished rebuild fades in (inspection). */
  get fading(): boolean { return this.fadeFrom >= 0; }

  /**
   * Compiles the cross-fade's program for `scene` (its lights and the race camera's layers) with the sky's first draw,
   * so the first change of weather does not stall a race frame on it.
   */
  prepareFade(scene: THREE.Scene, camera: THREE.Camera): void {
    if (this.blendReady || typeof this.renderer.compile !== 'function') return;
    this.blendReady = true;
    this.drawing(renderer => { renderer.setRenderTarget(this.cubes[this.back]!, 0); renderer.compile(this.fadeMesh, camera, scene); });
  }

  /**
   * The clouds' drift: with nothing else to draw and cloud in the sky, the hidden background cube is drawn again one face
   * a frame for the clock at the redraw's start, and swapped in once whole (every sixth frame: the clouds move a few
   * hundredths of a degree a swap). The environment keeps its light (the drift changes nothing it shows). True on a swap.
   */
  private driftStep(): boolean {
    const d = this.drifting;
    if (!(this.drift > 0) || !this.cloudy || !this.environmentTarget) { d.face = -1; return false; }
    // (Not while a rebuild fades in: the drift's swap would change the cube under the fade.)
    if (this.fadeFrom >= 0) return false;
    // The hidden cube's land (below the horizon) is the last rebuild's when it was drawn whole for this state; else (just
    // after a rebuild's swap) the whole of it is drawn once.
    const strips = this.hiddenWhole ? DRIFT_STRIPS : WHOLE_STRIPS;
    if (d.face < 0) {
      // A still clock and camera (a paused race, a capture) need no redraw.
      if (this.clock === this.drawnClock && this.origin.equals(this.drawnOrigin)) return false;
      d.face = 0; d.clock = this.clock; d.x = this.origin.x; d.z = this.origin.y;
    }
    this.setDrift(d.clock, d.x, d.z);
    const strip = strips[d.face]!;
    this.drawFace(this.back, strip[0], strip[1], strip[2], this.drawnSun);
    if (++d.face < strips.length) return false;
    d.face = -1; [this.front, this.back] = [this.back, this.front]; this.drawnClock = d.clock; this.drawnOrigin.set(d.x, d.z);
    // The cube now hidden was seen whole: its land is this state's if it was drawn whole for it.
    this.hiddenWhole = this.frontWhole; this.frontWhole = true;
    return true;
  }

  /**
   * The layers' offset (km) for a clock (s) and the camera's place (m): the low clouds' wind, the high ones' twice it, and
   * the camera's own travel under them all.
   */
  private setDrift(clock: number, x = this.origin.x, z = this.origin.y): void {
    const low = this.drift * clock / 1000, ox = x / 1000, oz = z / 1000;
    this.uniforms.skyDrift.value.set(WIND[0] * low + ox, WIND[1] * low + oz, 2 * WIND[0] * low + ox, 2 * WIND[1] * low + oz);
  }

  /** The lookup's half-float copy, uploaded on its next use. */
  private upload(): void {
    for (let i = 0; i < this.lutData.length; i++) this.lutHalf[i] = THREE.DataUtils.toHalfFloat(this.lutData[i]!);
    this.lut.needsUpdate = true;
  }

  /** The far ground below the horizon: the horizon haze, a little darker. */
  private ground(frame: RealLightFrame): void {
    const horizon = this.horizon(frame);
    this.uniforms.skyGround.value.set(horizon[0], horizon[1], horizon[2]).multiplyScalar(.55);
  }

  /**
   * The air's own radiance looking away from the key (the haze the far city dissolves into), from the lookup: the clear
   * sky half at the horizon, half a dozen degrees up (the in-scatter of a few kilometres of low air is bluer than the
   * whole horizon's path), the CIE deck at the horizon and the city's glow. `toward`: looking toward the key instead.
   */
  horizon(frame: RealLightFrame, toward = false): Rgb {
    const { width } = SKY_LUT, column = toward ? 0 : width - 1, i = column * 4, up = (HAZE_ROW * width + column) * 4, d = this.lutData;
    // The glow at the horizon: the clear night's dome (1) or the lit haze under the deck (2), as the sky draws it.
    // (At night the haze takes half the deck's glow: round 27 pass 4, the whole of it carried a lilac over the far street.)
    const clear = Number.isFinite(this.lutElevation) ? 1 - frame.cloud : 0, glow = (1 + frame.cloud) * (1 - .5 * frame.night);
    // Toward the set sun the haze takes the held band's orange (HOLD_BAND_TINT), as the sky behind it.
    const band = toward ? Math.max(THREE.MathUtils.clamp(frame.skyHold / SKY_HOLD, 0, 1), frame.skyGrade) : 0;
    const air: [number, number, number] = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      air[c] = ((d[i + c]! + d[up + c]!) * .5 * frame.skyGain * clear + frame.overcast[c]! * frame.cloud / 3 * 1.1
        + frame.cityGlow[c]! * glow) * (1 + (HOLD_BAND_TINT[c]! - 1) * band);
    }
    // As the sun comes up, the scatter lookup includes the bright aureole behind the bank. Scattering that
    // full light again through the mist turned the far end of the road yellow and hid the skyline.
    const light = afterglowShare(frame, this.broken) * THREE.MathUtils.smoothstep(frame.skyElevation, -.04, .01);
    if (!light) return air;
    const y = .2126 * air[0] + .7152 * air[1] + .0722 * air[2];
    const tint = toward ? HAZE_ROSE : HAZE_VIOLET;
    const level = y / (1 + y * (toward ? 1.8 : 2.6));
    for (let c = 0; c < 3; c++) air[c] = THREE.MathUtils.lerp(air[c]!, tint[c]! * level, .84 * light);
    return air;
  }

  /** Runs `draw` into the sky's own targets, leaving the renderer's target, clear, scissor and tone map as they were. */
  private drawing(draw: (renderer: THREE.WebGLRenderer) => void): void {
    const renderer = this.renderer, previous = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    const autoClear = renderer.autoClear, scissor = renderer.getScissorTest();
    const toneMapping = renderer.toneMapping;
    try {
      renderer.autoClear = false; renderer.setScissorTest(false); renderer.toneMapping = THREE.NoToneMapping;
      draw(renderer);
    } finally {
      renderer.setRenderTarget(previous, face, level);
      renderer.autoClear = autoClear; renderer.setScissorTest(scissor); renderer.toneMapping = toneMapping;
    }
  }

  /** The graduated filter's hold, grade and deck as drawn into the background (`visible`), or none (the environment). */
  private grads(visible: boolean): void {
    // Include more of the low cloud bank in the pass reflection.
    // Keep neutral skylight in the diffuse fill below the shop eaves.
    const reflected = this.uniforms.skyValley.value.x > 0 ? .38 : .18;
    this.uniforms.skyGlowShare.value = this.drawnGlow * (visible ? 1 : reflected);
    this.uniforms.skyHold.value = visible ? this.drawnHold : 0;
    this.uniforms.skyGrade.value = visible ? this.drawnGrade : 0;
    this.uniforms.skyDeck.value = visible ? this.drawnDeck : 0;
  }

  /** The visible sky (with the sun's disc) into background cube `index`. */
  private drawCube(index: number, sun: number): void {
    this.beginCube(sun);
    this.drawing(renderer => {
      this.uniforms.skySun.value.set(1, .9, .75).multiplyScalar(sun); this.grads(true);
      this.cubeCamera.renderTarget = this.cubes[index]!;
      this.cubeCamera.update(renderer, this.scene);
    });
  }

  /** A new state's cube: its sun, clock and place (the drift's), and the other cube's land now the old state's. */
  private beginCube(sun: number): void {
    this.drawnSun = sun; this.drawnClock = this.clock; this.drawnOrigin.copy(this.origin); this.drifting.face = -1;
    // (A spread rebuild's swap makes the cube drawn now the seen one.)
    this.frontWhole = true; this.hiddenWhole = false;
    this.setDrift(this.clock);
  }

  /** One face of the environment's source (a spread rebuild; its cube camera's faces are placed by its first update). */
  private drawEnvironmentFace(face: number): void {
    this.drawing(renderer => {
      this.uniforms.skySun.value.set(0, 0, 0); this.grads(false);
      renderer.setRenderTarget(this.environmentSource, face);
      renderer.render(this.scene, this.environmentCamera.children[face] as THREE.Camera);
    });
  }

  /**
   * Rows `from`..`to` (shares of the face from the bottom of its viewport) of one face of background cube `index` (a
   * drift redraw or a spread rebuild; the cube camera's faces are placed by its first update).
   */
  private drawFace(index: number, face: number, from: number, to: number, sun: number): void {
    const target = this.cubes[index]!, y = Math.round(from * CUBE);
    this.drawing(renderer => {
      this.uniforms.skySun.value.set(1, .9, .75).multiplyScalar(sun); this.grads(true);
      target.scissor.set(0, y, CUBE, Math.round(to * CUBE) - y); target.scissorTest = true;
      try {
        renderer.setRenderTarget(target, face);
        renderer.render(this.scene, this.cubeCamera.children[face] as THREE.Camera);
      } finally {
        target.scissor.set(0, 0, CUBE, CUBE); target.scissorTest = false;
      }
    });
  }

  /** The environment's source: the same sky without the sun's disc (the shadow-casting key carries its light). */
  private drawEnvironmentSource(): void {
    this.drawing(renderer => { this.uniforms.skySun.value.set(0, 0, 0); this.grads(false); this.environmentCamera.update(renderer, this.scene); });
  }

  /**
   * The image-based light: the environment's source filtered (PMREM) into the older of the two filtered targets (the
   * last fade has ended), then blended into the scene's (`blendEnvironment`).
   */
  private filterEnvironment(): void {
    this.drawing(() => {
      this.filtered = 1 - this.filtered;
      const target = this.pmrem.fromCubemap(this.environmentSource.texture, this.filteredTargets[this.filtered]);
      target.texture.name = 'Real sky environment (PMREM)';
      this.filteredTargets[this.filtered] = target;
      if (!this.environmentTarget) {
        // The scene's own, the same layout (three's cube-UV), kept: materials compiled against it never recompile.
        this.environmentTarget = target.clone();
        this.environmentTarget.texture.name = 'Real sky environment (seen)'; this.environmentTarget.scissorTest = false;
      }
    });
  }

  /** The scene's environment: the last state's filtered light and the new one's, at the new one's `share`. */
  private blendEnvironment(share: number): void {
    const to = this.filteredTargets[this.filtered], from = this.filteredTargets[1 - this.filtered] ?? to, shown = this.environmentTarget;
    if (!to || !from || !shown) return;
    const u = this.blendUniforms;
    u.blendFrom.value = from.texture; u.blendTo.value = to.texture; u.blendShare.value = share;
    this.drawing(renderer => {
      shown.viewport.set(0, 0, shown.width, shown.height);
      renderer.setRenderTarget(shown);
      renderer.render(this.blendScene, this.blendCamera);
    });
  }

  dispose(): void {
    this.renderer.domElement.removeEventListener?.('webglcontextrestored', this.restored);
    this.uniforms.skyVolume.value.dispose();
    this.lut.dispose(); this.cloudLut.dispose(); for (const cube of this.cubes) cube.dispose(); this.environmentSource.dispose(); this.environmentTarget?.dispose();
    for (const target of this.filteredTargets) target?.dispose();
    this.fadeMesh.geometry.dispose(); (this.fadeMesh.material as THREE.Material).dispose();
    for (const child of this.blendScene.children) { const mesh = child as THREE.Mesh; mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }
    this.pmrem.dispose(); this.material.dispose();
  }
}

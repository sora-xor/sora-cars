import * as THREE from 'three';
import { fillSkyLut, SKY_LUT, type RealLightFrame, type Rgb } from './light-moods';

/**
 * The real picture's sky (round 26, LIGHT): one radiance function, drawn three ways from the same numbers so what is
 * seen agrees with what lights and reflects:
 *
 * 1. a 512 HDR cube drawn straight from the radiance function (`background`, ours: three converts an equirect background
 *    into a cube once per texture and never again, so a rebuilt equirect would never reach the screen): the scene's
 *    visible background and what the local cube probe (reflections.ts) captures for the sky;
 * 2. a PMREM filtered from a 256 copy of the same function without the sun's disc (the shadow-casting key already carries the sun's direct
 *    light): the scene environment (image-based light on every material, the car paint's and glass's sky, and the
 *    pipeline's fallback where screen-space reflections miss);
 * 3. (clear nights) the stars and the moon are left to a later overlay; overcast and rainy skies need none.
 *
 * Both are rebuilt only when what is seen changes by a visible step (REBUILD_STEP of the sky's own radiance, the light's
 * direction only where a clear sky shows it), and on a moving clock (Tokyo's chapter dawn) at most every REBUILD_GAP
 * seconds unless the step is large: six 512 faces, six 256 faces and a 256 PMREM, about a millisecond, spread over
 * frames during a race (`update`). Every object is kept and reused.
 */
const CUBE = 512;
/** The environment's source cube: the PMREM keeps the 256 size the pipeline's reflections were tuned on (a quarter the filtering). */
const ENV_CUBE = 256;
/** A visible step of the sky's radiance (relative), a large one, and the least time between rebuilds for a small one. */
const REBUILD_STEP = 0.04, REBUILD_LARGE = 0.15, REBUILD_GAP = 0.75;
/** The lookup's rows a spread rebuild computes per frame (about a quarter of the 2-3 ms the whole lookup takes). */
const SPREAD_ROWS = 8;
/** The sun's disc as drawn by default (RealSky.sunCap): 40 is white through any exposure the moods use, a tight glare. */
export const SUN_CAP = 40;
/** The lookup row of the haze's upper half: (12 / 31)^2 x 90 degrees, about 13.5 degrees up. */
const HAZE_ROW = 12;

const SKY_GLSL = /* glsl */ `
uniform sampler2D skyLut;
uniform vec3 skyLight;        // unit direction toward the key (sun or moon)
uniform float skyGain;        // the scatter lookup's gain (per unit source irradiance)
uniform vec3 skyOvercast;     // CIE overcast zenith radiance
uniform vec3 skyCityGlow;     // the city's light under the deck and in the low haze
uniform float skyCloud;       // 0 clear .. 1 overcast
uniform vec3 skySun;          // the sun's disc radiance (0 when hidden)
uniform vec3 skyGround;       // below the horizon: the far ground's radiance
uniform vec3 skyCloudLight;   // the key's light on a white cloud's lit side (radiance), 0 with no key
uniform float skyBroken;      // 1 broken cloud below half cover, 0 an even blend toward the deck (A/B)
const float SKY_PI = 3.14159265;
float skyHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float skyNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(skyHash(i), skyHash(i + vec3(1, 0, 0)), f.x), mix(skyHash(i + vec3(0, 1, 0)), skyHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(skyHash(i + vec3(0, 0, 1)), skyHash(i + vec3(1, 0, 1)), f.x), mix(skyHash(i + vec3(0, 1, 1)), skyHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// The deck's banks: four octaves of value noise over the cloud base (rotated between octaves, no grid), 0..1.
float skyBanks(vec2 p) {
  float s = 0., a = .5;
  for (int i = 0; i < 4; i++) { s += a * skyNoise(vec3(p, float(i) * 7.13)); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; }
  return s / .9375;
}
vec3 realSky(vec3 dir) {
  float e = asin(clamp(dir.y, -1., 1.)), eh = max(e, 0.);
  vec2 a = normalize(dir.xz + vec2(1e-6, 0.)), l = normalize(skyLight.xz + vec2(1e-6, 0.));
  float az = acos(clamp(dot(a, l), -1., 1.));
  float v = sqrt(eh / (SKY_PI * .5));
  vec2 uv = vec2(az / SKY_PI * ${(SKY_LUT.width - 1).toFixed(1)} / ${SKY_LUT.width.toFixed(1)} + ${(0.5 / SKY_LUT.width).toFixed(6)},
    v * ${(SKY_LUT.height - 1).toFixed(1)} / ${SKY_LUT.height.toFixed(1)} + ${(0.5 / SKY_LUT.height).toFixed(6)});
  vec3 clear = texture2D(skyLut, uv).rgb * skyGain;
  // CIE standard overcast: the zenith three times the horizon. The deck's underside in soft lighter and darker banks
  // (thicker, lower cloud takes more of the light: the day's from above, the city's from below at night), about 1.9 to 1
  // as the target's rainy night samples, its mean the deck's own; the banks melt into an even haze toward the horizon.
  float cie = (1. + 2. * sin(eh)) / 3.;
  vec2 deck = dir.xz / max(dir.y + .12, .12);
  float body = mix(1., .7 + .6 * smoothstep(.3, .75, skyBanks(deck * .8)), smoothstep(.02, .25, eh));
  vec3 over = skyOvercast * cie * body;
  // The city's light: a dome low over the horizon on a clear night; under cloud the whole deck's underside, rising into
  // the lit haze over the far blocks (about five times the zenith's at the horizon).
  vec3 glow = skyCityGlow * (exp(-eh / .1) * (1. - skyCloud) + skyCloud * (.4 + 1.6 * exp(-eh / .15)) * body);
  // Cloud cover up to about half is broken cloud over the clear sky (below); from there the deck closes over it.
  float deckShare = mix(skyCloud, smoothstep(.5, .95, skyCloud), skyBroken);
  vec3 sky = mix(clear, over, deckShare) + glow;
  // Broken cloud (cumulus a kilometre or two up) covering about its cover of the sky: the deck's noise on its own layer,
  // cut at the share it covers, soft edged. A cloud's lit side takes the key's light (white by day, the moon's at
  // night), brighter toward the light (forward scattering) and on its thin edges; its base and shaded side the low
  // sky's light toward the sun (warm undersides at dusk and dawn, when the sun is below the clouds), greyer where thick.
  // Toward the horizon the clouds crowd together and fade into the haze.
  float cover = skyCloud * (1. - deckShare) * skyBroken, density = 0.;
  if (cover > .005 && dir.y > 0.) {
    vec2 layer = dir.xz / (dir.y + .06) * .55 + vec2(11.3, 4.7);
    float n = skyBanks(layer) * .75 + .25 * skyNoise(vec3(layer * 6.1, 3.3));
    float cut = .5 + .18 * (1. - 2. * cover);
    float thick = smoothstep(cut, cut + .22, n);
    density = smoothstep(cut - .03, cut + .07, n) * smoothstep(.01, .1, eh);
    float toward = dot(normalize(dir), skyLight);
    // The base's light: the sky's own (about twice its zenith's radiance) by day; with the sun low or set, its light
    // from below the clouds, the horizon's glow toward it (warm at dusk and dawn).
    vec3 zenithSky = texture2D(skyLut, vec2(${(0.5 / SKY_LUT.width).toFixed(6)}, ${(1 - 0.5 / SKY_LUT.height).toFixed(6)})).rgb * skyGain;
    vec3 towardSun = texture2D(skyLut, vec2(${(0.5 / SKY_LUT.width).toFixed(6)}, ${(0.5 / SKY_LUT.height).toFixed(6)})).rgb * skyGain;
    vec3 under = mix(zenithSky * 2., towardSun * .8, 1. - smoothstep(-.02, .2, skyLight.y));
    vec3 cloud = skyCloudLight * (.55 + .45 * smoothstep(-.2, 1., toward)) * (1. - .45 * thick)
      + under * (1. - .4 * thick) + glow;
    sky = mix(sky, cloud, density);
  }
  // The sun's disc (0.53 degrees across: its edge from 0.24 to 0.29 degrees off centre) with a little limb darkening.
  float c = dot(dir, skyLight);
  sky += skySun * smoothstep(.999987, .999991, c) * (1. - deckShare) * (1. - density);
  // Below the horizon: the haze thickens into the far ground (smoothstep's edges in order: GLSL ES leaves e0 > e1 undefined).
  // Bounded under the half float's 65504 (the day sun's disc).
  return min(mix(sky, skyGround, 1. - smoothstep(-.06, 0., e)), vec3(6e4));
}`;

export class RealSky {
  private lutData = new Float32Array(SKY_LUT.width * SKY_LUT.height * 4);
  /** A spread rebuild's lookup, filled a few rows a frame, then swapped with `lutData`. */
  private lutNext = new Float32Array(SKY_LUT.width * SKY_LUT.height * 4);
  private readonly lutHalf = new Uint16Array(SKY_LUT.width * SKY_LUT.height * 4);
  private readonly lut = new THREE.DataTexture(this.lutHalf, SKY_LUT.width, SKY_LUT.height, THREE.RGBAFormat, THREE.HalfFloatType);
  readonly uniforms = {
    skyLut: { value: this.lut as THREE.Texture },
    skyLight: { value: new THREE.Vector3(0, 1, 0) },
    skyGain: { value: 0 },
    skyOvercast: { value: new THREE.Vector3() },
    skyCityGlow: { value: new THREE.Vector3() },
    skyCloud: { value: 1 },
    skySun: { value: new THREE.Vector3() },
    skyGround: { value: new THREE.Vector3() },
    skyCloudLight: { value: new THREE.Vector3() },
    skyBroken: { value: 1 },
  };
  /**
   * The visible background (and the probe's sky) and the one a spread rebuild draws into: they swap when it ends, with
   * the environment filtered in the same frame, so what is seen and what lights it change together.
   */
  private readonly cubes = [0, 1].map(() => {
    const cube = new THREE.WebGLCubeRenderTarget(CUBE, { type: THREE.HalfFloatType, generateMipmaps: false,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    cube.texture.name = 'Real sky background (cube)'; cube.texture.colorSpace = THREE.LinearSRGBColorSpace;
    return cube;
  });
  private front = 0;
  private readonly environmentSource = new THREE.WebGLCubeRenderTarget(ENV_CUBE, { type: THREE.HalfFloatType,
    generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  private environmentTarget: THREE.WebGLRenderTarget | null = null;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly scene = new THREE.Scene();
  private readonly cubeCamera: THREE.CubeCamera;
  private readonly environmentCamera: THREE.CubeCamera;
  private readonly material: THREE.ShaderMaterial;
  private lutElevation = NaN;
  /** The last drawn state (what is seen, or a spread rebuild's goal): rebuild when it moves by a visible step. */
  private readonly drawn = new Float32Array(13).fill(NaN);
  private readonly next = new Float32Array(13);
  private lastBuild = -Infinity;
  /** A rebuild in progress (null: none): its step, the lookup row it has reached, the light's elevation, the sun's disc. */
  private build: { stage: number; row: number; elevation: number; sun: number } | null = null;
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
  /** Broken cloud below half cover (1), or the even blend toward the deck (0; A/B). */
  broken = 1;
  /**
   * A restored WebGL context keeps the cubes' and the environment's targets but not what was drawn into them (three
   * re-creates them empty): forget the drawn state and any spread rebuild, so the next update draws them all at once.
   */
  private readonly restored = () => {
    this.drawn.fill(NaN); this.lutElevation = NaN; this.lut.needsUpdate = true; this.build = null; this.whole = NaN; this.immediate = true;
  };

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    renderer.domElement.addEventListener?.('webglcontextrestored', this.restored);
    this.lut.name = 'Real sky scatter'; this.lut.colorSpace = THREE.NoColorSpace;
    this.lut.minFilter = this.lut.magFilter = THREE.LinearFilter;
    this.lut.wrapS = this.lut.wrapT = THREE.ClampToEdgeWrapping;
    this.material = new THREE.ShaderMaterial({
      name: 'Real sky cube', uniforms: this.uniforms, side: THREE.BackSide,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `${SKY_GLSL}
varying vec3 vDir;
void main() { gl_FragColor = vec4(realSky(normalize(vDir)), 1.); }`,
      depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, fog: false,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), this.material);
    box.frustumCulled = false;
    this.scene.add(box);
    // Kept out of the scene graph: CubeCamera.update places its own faces when it has no parent.
    this.cubeCamera = new THREE.CubeCamera(0.1, 10, this.cubes[0]!);
    this.environmentCamera = new THREE.CubeCamera(0.1, 10, this.environmentSource);
    this.environmentSource.texture.colorSpace = THREE.LinearSRGBColorSpace;
    this.pmrem = new THREE.PMREMGenerator(renderer);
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
    if (this.build && !force) { this.advanceLookup(); return true; }
    const n = this.next, clear = frame.skyGain * (1 - frame.cloud);
    // What is seen: the clear sky's gain and the light's direction where it shows, the deck, the glow, the sun's disc.
    const shown = clear > 0 || sunVisible > 0 ? 1 : 0;
    n[0] = light.x * shown; n[1] = light.y * shown; n[2] = light.z * shown; n[3] = clear;
    for (let c = 0; c < 3; c++) {
      n[4 + c] = frame.overcast[c]! * frame.cloud;
      n[7 + c] = frame.cityGlow[c]! * (1 + frame.cloud);
    }
    n[10] = frame.skyGain * sunVisible * (1 - frame.cloud); n[11] = this.sunCap; n[12] = this.broken;
    // (A whole draw still queued takes the newer state whole too.)
    const atOnce = force || this.immediate || !this.environmentTarget || Number.isFinite(this.whole);
    let step = atOnce || this.drawn[11] !== n[11] || this.drawn[12] !== n[12] ? Infinity : 0;
    for (let i = 0; i < 12 && step < Infinity; i++) {
      const a = this.drawn[i]!, b = n[i]!;
      // The direction in radians-ish (a hundredth is the visible step), the radiances relative.
      const d = i < 3 ? Math.abs(a - b) / .01 * REBUILD_STEP : Math.abs(a - b) / Math.max(Math.abs(b), Math.abs(a), 1e-6);
      step = Number.isFinite(d) ? Math.max(step, d) : Infinity;
    }
    if (!(step >= REBUILD_LARGE || (step >= REBUILD_STEP && now - this.lastBuild >= REBUILD_GAP))) return this.pending;
    this.drawn.set(n); this.lastBuild = now;
    const elevation = Math.asin(THREE.MathUtils.clamp(light.y, -1, 1));
    // The scatter lookup only where a clear sky or the sun shows it.
    const lookup = shown && !(Math.abs(elevation - this.lutElevation) < .009);
    // The drawing's uniforms (only the cubes read them: the sky on screen is the drawn cube until the swap).
    const u = this.uniforms;
    u.skyLight.value.copy(light).normalize();
    u.skyGain.value = shown ? frame.skyGain : 0;
    u.skyCloud.value = frame.cloud;
    u.skyBroken.value = this.broken > 0 ? 1 : 0;
    u.skyOvercast.value.fromArray(frame.overcast as unknown as number[]);
    u.skyCityGlow.value.fromArray(frame.cityGlow as unknown as number[]);
    // A white cloud's lit side under the key: its irradiance times a cloud's albedo (.8) over pi, in the scene's units.
    const cloudLight = frame.keyIntensity * .8 / Math.PI;
    u.skyCloudLight.value.set(frame.keyColour[0] * cloudLight, frame.keyColour[1] * cloudLight, frame.keyColour[2] * cloudLight);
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
    this.build = { stage: lookup ? 0 : 1, row: 0, elevation, sun };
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
   * a spread rebuild one of its steps a frame: the hidden background cube, the environment's source, then the filter
   * and the swap. Returns true when a rebuild finished this frame (the visible sky and its light changed).
   */
  render(): boolean {
    if (Number.isFinite(this.whole)) {
      const sun = this.whole;
      this.whole = NaN;
      this.drawCube(this.front, sun); this.drawEnvironmentSource(); this.filterEnvironment();
      this.generations++;
      return true;
    }
    const b = this.build;
    if (!b || b.stage === 0) return false;
    if (b.stage === 1) { this.drawCube(1 - this.front, b.sun); b.stage = 2; return false; }
    if (b.stage === 2) { this.drawEnvironmentSource(); b.stage = 3; return false; }
    this.filterEnvironment(); this.front = 1 - this.front; this.build = null; this.groundFrame = null;
    this.generations++;
    return true;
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
    const clear = Number.isFinite(this.lutElevation) ? 1 - frame.cloud : 0, glow = 1 + frame.cloud;
    return [0, 1, 2].map(c => (d[i + c]! + d[up + c]!) * .5 * frame.skyGain * clear + frame.overcast[c]! * frame.cloud / 3 * 1.1
      + frame.cityGlow[c]! * glow) as unknown as Rgb;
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

  /** The visible sky (with the sun's disc) into background cube `index`. */
  private drawCube(index: number, sun: number): void {
    this.drawing(renderer => {
      this.uniforms.skySun.value.set(1, .9, .75).multiplyScalar(sun);
      this.cubeCamera.renderTarget = this.cubes[index]!;
      this.cubeCamera.update(renderer, this.scene);
    });
  }

  /** The environment's source: the same sky without the sun's disc (the shadow-casting key carries its light). */
  private drawEnvironmentSource(): void {
    this.drawing(renderer => { this.uniforms.skySun.value.set(0, 0, 0); this.environmentCamera.update(renderer, this.scene); });
  }

  /** The image-based light: the environment's source filtered (PMREM) into the environment target, in place. */
  private filterEnvironment(): void {
    this.drawing(() => {
      this.environmentTarget = this.pmrem.fromCubemap(this.environmentSource.texture, this.environmentTarget);
      this.environmentTarget.texture.name = 'Real sky environment (PMREM)';
    });
  }

  dispose(): void {
    this.renderer.domElement.removeEventListener?.('webglcontextrestored', this.restored);
    this.lut.dispose(); for (const cube of this.cubes) cube.dispose(); this.environmentSource.dispose(); this.environmentTarget?.dispose();
    this.pmrem.dispose(); this.material.dispose();
  }
}

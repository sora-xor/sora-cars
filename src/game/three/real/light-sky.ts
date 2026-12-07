import * as THREE from 'three';
import { fillSkyLut, SKY_LUT, type RealLightFrame, type Rgb } from './light-moods';

/**
 * The real picture's sky (round 26, LIGHT): one radiance function, drawn three ways from the same numbers so what is
 * seen agrees with what lights and reflects:
 *
 * 1. an equirectangular HDR image (1024 x 512, linear), copied into a cube (`background`) that is the scene's visible
 *    background and what the local cube probe (reflections.ts) captures for the sky. The copy is ours: three converts an
 *    equirect background into a cube once per texture and never again, so a rebuilt sky would never reach the screen;
 * 2. a PMREM filtered from that image: the scene environment (image-based light on every material, the car paint's and
 *    glass's sky, and the pipeline's fallback where screen-space reflections miss);
 * 3. (clear nights) the stars and the moon are left to a later overlay; overcast and rainy skies need none.
 *
 * Both are rebuilt only when the light moves enough to see (the mood's daylight, the key's elevation, the weather):
 * the sky shader draws half a million pixels and the PMREM filters a 256 cube, about a millisecond together, a few
 * times a minute on Tokyo's chapter clock and never while a mood holds.
 */
const EQUIRECT = { width: 1024, height: 512 } as const;

const SKY_GLSL = /* glsl */ `
uniform sampler2D skyLut;
uniform vec3 skyLight;        // unit direction toward the key (sun or moon)
uniform float skyGain;        // the scatter lookup's gain (per unit source irradiance)
uniform vec3 skyOvercast;     // CIE overcast zenith radiance
uniform vec3 skyCityGlow;     // the city's light under the deck and in the low haze
uniform float skyCloud;       // 0 clear .. 1 overcast
uniform vec3 skySun;          // the sun's disc radiance (0 when hidden)
uniform vec3 skyGround;       // below the horizon: the far ground's radiance
const float SKY_PI = 3.14159265;
float skyHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float skyNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(skyHash(i), skyHash(i + vec3(1, 0, 0)), f.x), mix(skyHash(i + vec3(0, 1, 0)), skyHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(skyHash(i + vec3(0, 0, 1)), skyHash(i + vec3(1, 0, 1)), f.x), mix(skyHash(i + vec3(0, 1, 1)), skyHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 realSky(vec3 dir) {
  float e = asin(clamp(dir.y, -1., 1.)), eh = max(e, 0.);
  vec2 a = normalize(dir.xz + vec2(1e-6, 0.)), l = normalize(skyLight.xz + vec2(1e-6, 0.));
  float az = acos(clamp(dot(a, l), -1., 1.));
  float v = sqrt(eh / (SKY_PI * .5));
  vec2 uv = vec2(az / SKY_PI * ${(SKY_LUT.width - 1).toFixed(1)} / ${SKY_LUT.width.toFixed(1)} + ${(0.5 / SKY_LUT.width).toFixed(6)},
    v * ${(SKY_LUT.height - 1).toFixed(1)} / ${SKY_LUT.height.toFixed(1)} + ${(0.5 / SKY_LUT.height).toFixed(6)});
  vec3 clear = texture2D(skyLut, uv).rgb * skyGain;
  // CIE standard overcast: the zenith three times the horizon. A low, soft mottle (the deck's thickness), no shapes.
  float cie = (1. + 2. * sin(eh)) / 3.;
  vec3 deck = dir / max(dir.y + .12, .12);
  float mottle = skyNoise(deck * .9) * .6 + skyNoise(deck * 2.3) * .3 + skyNoise(deck * 5.1) * .1;
  vec3 over = skyOvercast * cie * (.84 + .32 * mottle);
  // The city's light: a dome low over the horizon on a clear night, the whole deck's underside under cloud.
  vec3 glow = skyCityGlow * (exp(-eh / .1) + skyCloud * (.22 + .12 * mottle) * (1. - .5 * smoothstep(0., 1.2, eh)));
  vec3 sky = mix(clear, over, skyCloud) + glow;
  // The sun's disc (0.53 degrees) with a little limb darkening.
  float c = dot(dir, skyLight);
  sky += skySun * smoothstep(.999955, .99998, c) * (1. - skyCloud);
  // Below the horizon: the haze thickens into the far ground (smoothstep's edges in order: GLSL ES leaves e0 > e1 undefined).
  // Bounded under the half float's 65504 (the day sun's disc).
  return min(mix(sky, skyGround, 1. - smoothstep(-.06, 0., e)), vec3(6e4));
}`;

export class RealSky {
  private readonly lutData = new Float32Array(SKY_LUT.width * SKY_LUT.height * 4);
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
  };
  /** The visible background and the probe's sky. */
  readonly image = new THREE.WebGLRenderTarget(EQUIRECT.width, EQUIRECT.height, {
    type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, generateMipmaps: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
  });
  /** The visible background: the image as a cube, recopied on every rebuild. */
  readonly background = new THREE.WebGLCubeRenderTarget(EQUIRECT.height, { type: THREE.HalfFloatType, generateMipmaps: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  private environmentTarget: THREE.WebGLRenderTarget | null = null;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly material: THREE.ShaderMaterial;
  private lutElevation = NaN;
  /** The last drawn state: rebuild when any of these moves more than a visible step. */
  private readonly drawn = new Float32Array(16).fill(NaN);
  private readonly next = new Float32Array(16);
  /** Rebuilds so far (inspection). */
  generations = 0;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.lut.name = 'Real sky scatter'; this.lut.colorSpace = THREE.NoColorSpace;
    this.lut.minFilter = this.lut.magFilter = THREE.LinearFilter;
    this.lut.wrapS = this.lut.wrapT = THREE.ClampToEdgeWrapping;
    this.image.texture.name = 'Real sky radiance (equirect)';
    this.image.texture.colorSpace = THREE.LinearSRGBColorSpace;
    this.image.texture.mapping = THREE.EquirectangularReflectionMapping;
    this.background.texture.name = 'Real sky background (cube)';
    this.material = new THREE.ShaderMaterial({
      name: 'Real sky equirect', uniforms: this.uniforms,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `${SKY_GLSL}
varying vec2 vUv;
void main() {
  // three's equirectangular convention (equirectUv): u = atan(z, x) / 2pi + .5, v = asin(y) / pi + .5.
  float azimuth = (vUv.x - .5) * 2. * SKY_PI, latitude = (vUv.y - .5) * SKY_PI;
  vec3 dir = vec3(cos(azimuth) * cos(latitude), sin(latitude), sin(azimuth) * cos(latitude));
  gl_FragColor = vec4(realSky(dir), 1.);
}`,
      depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.pmrem = new THREE.PMREMGenerator(renderer);
  }

  /** The filtered environment (null until the first update). */
  get environment(): THREE.Texture | null { return this.environmentTarget?.texture ?? null; }

  /**
   * This frame's sky from the mood frame and the key's direction. Rebuilds the image and the environment when the sky
   * changed visibly; returns true when it did.
   */
  update(frame: RealLightFrame, light: THREE.Vector3, sunVisible: number, force = false): boolean {
    const n = this.next;
    n[0] = light.x; n[1] = light.y; n[2] = light.z;
    n[3] = frame.skyGain; n[4] = frame.cloud;
    n.set(frame.overcast, 5); n.set(frame.cityGlow, 8); n[11] = sunVisible; n[12] = frame.night;
    let changed = force || !(this.environmentTarget);
    // Under a full overcast with no clear-sky share the light's direction changes nothing visible.
    const hidden = frame.cloud >= 0.999 && frame.skyGain * (1 - frame.cloud) <= 0 && sunVisible <= 0;
    for (let i = hidden ? 3 : 0; i < 13 && !changed; i++) {
      const a = this.drawn[i]!, b = n[i]!;
      // Two percent of the value (or a hundredth of a radian for the direction) is the visible step.
      if (!(Math.abs(a - b) <= Math.max(Math.abs(b) * .02, i < 3 ? .01 : 1e-5))) changed = true;
    }
    if (!changed) return false;
    this.drawn.set(n);
    const elevation = Math.asin(THREE.MathUtils.clamp(light.y, -1, 1));
    if (!(Math.abs(elevation - this.lutElevation) < .009) && !(hidden && Number.isFinite(this.lutElevation))) {
      this.lutElevation = elevation;
      fillSkyLut(this.lutData, elevation);
      for (let i = 0; i < this.lutData.length; i++) this.lutHalf[i] = THREE.DataUtils.toHalfFloat(this.lutData[i]!);
      this.lut.needsUpdate = true;
    }
    const u = this.uniforms;
    u.skyLight.value.copy(light).normalize();
    u.skyGain.value = frame.skyGain;
    u.skyCloud.value = frame.cloud;
    u.skyOvercast.value.fromArray(frame.overcast as unknown as number[]);
    u.skyCityGlow.value.fromArray(frame.cityGlow as unknown as number[]);
    // The sun's disc: about 1.2e5 times the clear sky beside it by day; kept under half-float range.
    u.skySun.value.set(1, .9, .75).multiplyScalar(frame.skyGain * 600 * sunVisible);
    // The far ground below the horizon: the horizon haze, a little darker.
    const horizon = this.horizon(frame);
    u.skyGround.value.set(horizon[0], horizon[1], horizon[2]).multiplyScalar(.55);
    this.draw();
    this.generations++;
    return true;
  }

  /** The horizon's radiance looking away from the key (the haze the far city dissolves into), from the lookup. */
  horizon(frame: RealLightFrame): Rgb {
    const { width } = SKY_LUT, i = (width - 1) * 4, d = this.lutData;
    const clear = 1 - frame.cloud, glow = 1 + frame.cloud * .22;
    // The lookup's first row (the horizon) at the far column (away from the light), and the CIE deck at the horizon.
    return [0, 1, 2].map(c => d[i + c]! * frame.skyGain * clear + frame.overcast[c]! * frame.cloud / 3 * 1.1
      + frame.cityGlow[c]! * glow) as unknown as Rgb;
  }

  private draw(): void {
    const renderer = this.renderer, previous = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    const autoClear = renderer.autoClear, scissor = renderer.getScissorTest();
    const toneMapping = renderer.toneMapping;
    try {
      renderer.autoClear = false; renderer.setScissorTest(false); renderer.toneMapping = THREE.NoToneMapping;
      renderer.setRenderTarget(this.image);
      renderer.render(this.scene, this.camera);
      this.background.fromEquirectangularTexture(renderer, this.image.texture);
      this.environmentTarget = this.pmrem.fromEquirectangular(this.image.texture, this.environmentTarget);
      this.environmentTarget.texture.name = 'Real sky environment (PMREM)';
    } finally {
      renderer.setRenderTarget(previous, face, level);
      renderer.autoClear = autoClear; renderer.setScissorTest(scissor); renderer.toneMapping = toneMapping;
    }
  }

  dispose(): void {
    this.lut.dispose(); this.image.dispose(); this.background.dispose(); this.environmentTarget?.dispose(); this.pmrem.dispose(); this.material.dispose();
  }
}

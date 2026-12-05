import * as THREE from 'three';
import { artTarget, stageMaterial, type PixelArtFrame, type PixelArtSharedUniforms, type PixelArtStage } from './stages';

/**
 * Graphics round 25 (light): the air between the camera and the world, after the grade, in graded OKLab.
 *
 * Aerial perspective. The cutscene paintings step every far plane back in value and hue toward the sky behind it: toward
 * a low sun the distance dissolves into its warm glow (sunrise-wide's valley, the Nikko and Tokyo sunrise repaints'
 * vanishing points), away from it into cool violet; at night the far street sinks into the horizon's plum city glow
 * while its lamps keep their light. The race had one mauve FogExp2 in every direction. Here each world cell moves toward
 * the painted sky's own horizon colour in its direction (the sky's toward-sun and away-from-sun stops, which world.ts
 * reads from painted-sky.ts every frame), by an amount that grows with its distance. Bright emitters keep their colour.
 *
 * Framing. The paintings keep their darkest values at the frame's edges and corners and the light in the middle, where
 * the subject and the road ahead are: the value falls off toward the edges (more at night).
 *
 * Every amount at 0 skips the stage: the frame is the one before the round.
 */
export interface AtmosphereOptions {
  /** Aerial perspective by day, dusk and dawn (0 off): the most of the horizon colour a distant cell takes. */
  aerial: number;
  /** The same at night (setNight 1). */
  nightAerial: number;
  /** Distance (m) in front of the camera where the haze starts. */
  aerialStart: number;
  /** Distance (m) past the start at which a cell takes about 63% of `aerial` (the haze is 1 - exp(-(d / this)^2)). */
  aerialDistance: number;
  /**
   * Height (m) above the camera over which the haze thins to 1/e (the air is densest low down): the far street at eye
   * level dissolves into the horizon while SORA's airship (92 m up), roof balloons and high crowns keep their colour,
   * as the paintings draw them. 0: no thinning.
   */
  aerialHeight: number;
  /** Extra haze toward the sun (forward scattering), times the sun's own glow (0 at night). */
  aerialSun: number;
  /** Exposure-scaled luminance from which an emitter starts to keep its own colour, and where it keeps all of it. */
  aerialEmitter: number;
  aerialEmitterFull: number;
  /** Value falloff toward the frame's edges by day (OKLab L share lost in the corners; 0 off) and at night. */
  vignette: number;
  nightVignette: number;
}

export const ATMOSPHERE_DEFAULTS: AtmosphereOptions = {
  aerial: .7, nightAerial: .5, aerialStart: 30, aerialDistance: 240, aerialHeight: 50, aerialSun: .35, aerialEmitter: .9,
  aerialEmitterFull: 2.4,
  vignette: .1, nightVignette: .16,
};

/** Display sRGB (0-1) to OKLab, for the horizon colours (same matrices as glsl.ts). */
export function displayToOklab(r: number, g: number, b: number, out = new THREE.Vector3()): THREE.Vector3 {
  const lin = (c: number) => { c = THREE.MathUtils.clamp(Number.isFinite(c) ? c : 0, 0, 1); return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
  const R = lin(r), G = lin(g), B = lin(b);
  const l = Math.cbrt(.4122214708 * R + .5363325363 * G + .0514459929 * B);
  const m = Math.cbrt(.2119034982 * R + .6806995451 * G + .1073969566 * B);
  const s = Math.cbrt(.0883024619 * R + .2817188376 * G + .6299787005 * B);
  return out.set(.2104542553 * l + .7936177850 * m - .0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + .4505937099 * s,
    .0259040371 * l + .7827717662 * m - .8086757660 * s);
}

/**
 * The haze a cell takes at a distance (m) and a height above the camera (m) with the given options' day/night amount
 * (`amount`), before the sun and emitter terms: pure, for tests (the shader's formula).
 */
export function aerialHaze(distance: number, amount: number, start: number, scale: number, height = 0, scaleHeight = 0): number {
  if (!(amount > 0) || !(scale > 0)) return 0;
  const d = Math.max(0, distance - start) / scale;
  const thin = scaleHeight > 0 ? Math.exp(-Math.max(0, Number.isFinite(height) ? height : 0) / scaleHeight) : 1;
  return Math.min(1, amount) * (1 - Math.exp(-d * d)) * thin;
}

export function createAtmosphereStage(shared: PixelArtSharedUniforms, exposure: THREE.IUniform<number>) {
  const uniforms = {
    // x: amount (this hour), y: start (m), z: distance scale (m), w: extra toward the sun (times the sun's glow).
    atmosphereHaze: { value: new THREE.Vector4() },
    // x, y: emitter luminance where it starts / fully keeps its colour; z: edge falloff (OKLab L share); w: 1 with a sun.
    atmosphereShape: { value: new THREE.Vector4() },
    atmosphereToward: { value: new THREE.Vector3(.5, 0, 0) },
    atmosphereAway: { value: new THREE.Vector3(.5, 0, 0) },
    atmosphereSun: { value: new THREE.Vector3(0, 1, 0) },
    // 1 / aerialHeight (0: no thinning with height).
    atmosphereThin: { value: 0 },
    atmosphereExposure: exposure,
  };
  const material = stageMaterial('SORA pixel-art atmosphere', shared, /* glsl */ `
uniform vec4 atmosphereHaze;
uniform vec4 atmosphereShape;
uniform vec3 atmosphereToward;
uniform vec3 atmosphereAway;
uniform vec3 atmosphereSun;
uniform float atmosphereThin;
uniform float atmosphereExposure;
layout(location = 0) out vec4 outGraded;
void main() {
  ivec2 cell = artCell();
  vec4 lab = texelFetch(graded, cell, 0);
  vec4 data = texelFetch(resolvedData, cell, 0);
  vec2 centre = vec2(cell) + .5;
  // The painted sky already is the air; car cells keep their paint up close and take the haze far away like the world.
  float world = 1. - clamp(data.w, 0., 1.);
  if (atmosphereHaze.x > 0. && world > 0.) {
    vec3 view = artViewPosition(centre, data.x);
    float distance = length(view);
    float d = max(distance - atmosphereHaze.y, 0.) / max(atmosphereHaze.z, 1.);
    vec3 offset = mat3(artCameraWorld) * view;
    vec3 ray = normalize(offset);
    vec2 flatRay = normalize(ray.xz + vec2(1e-5, 0.)), flatSun = normalize(atmosphereSun.xz + vec2(1e-5, 0.));
    // The painted sky's own blend between its away and toward stops (painted-sky.ts raceSky: sunward).
    float sunward = smoothstep(-.25, 1., dot(flatRay, flatSun));
    vec3 haze = mix(atmosphereAway, atmosphereToward, sunward);
    float forward = pow(max(dot(ray, atmosphereSun), 0.), 6.) * atmosphereShape.w;
    float amount = min(1., atmosphereHaze.x * (1. + atmosphereHaze.w * forward)) * (1. - exp(-d * d));
    // Lamps, lit windows and signs keep their own light through the haze.
    float emitter = artLuminance(texelFetch(resolvedColor, cell, 0).rgb) * atmosphereExposure;
    // The skyline (520 m) and far-land (560 m) shells carry their own directional haze (period-city/far-land.ts).
    amount *= world * (1. - smoothstep(atmosphereShape.x, atmosphereShape.y, emitter)) * (1. - smoothstep(470., 515., distance))
      // The air thins with height above the camera.
      * exp(-max(offset.y, 0.) * atmosphereThin);
    lab.xyz = mix(lab.xyz, haze, amount);
  }
  if (atmosphereShape.z > 0.) {
    vec2 p = (centre / artSize - .5) * vec2(2., 2.);
    float edge = smoothstep(.35, 1.35, length(p * vec2(.82, 1.)));
    lab.x *= 1. - atmosphereShape.z * edge * edge;
  }
  outGraded = lab;
}`, uniforms);
  const output = artTarget(THREE.HalfFloatType, 'SORA pixel-art atmosphere');
  let night = 0;
  const settings: AtmosphereOptions = { ...ATMOSPHERE_DEFAULTS };
  const finite = (value: number, fallback = 0) => Number.isFinite(value) ? value : fallback;
  const update = () => {
    const amount = Math.max(0, THREE.MathUtils.lerp(finite(settings.aerial), finite(settings.nightAerial), night));
    uniforms.atmosphereHaze.value.set(Math.min(1, amount), Math.max(0, finite(settings.aerialStart)), Math.max(1, finite(settings.aerialDistance, 1)),
      Math.max(0, finite(settings.aerialSun)));
    const height = finite(settings.aerialHeight);
    uniforms.atmosphereThin.value = height > 0 ? 1 / Math.max(1, height) : 0;
    const vignette = THREE.MathUtils.clamp(THREE.MathUtils.lerp(finite(settings.vignette), finite(settings.nightVignette), night), 0, .6);
    uniforms.atmosphereShape.value.x = Math.max(0, finite(settings.aerialEmitter));
    uniforms.atmosphereShape.value.y = Math.max(uniforms.atmosphereShape.value.x + 1e-3, finite(settings.aerialEmitterFull));
    uniforms.atmosphereShape.value.z = vignette;
    stage.enabled = uniforms.atmosphereHaze.value.x > 0 || vignette > 0;
  };
  const stage: PixelArtStage = {
    name: 'atmosphere', enabled: true,
    setSize(grid) { output.setSize(grid.artWidth, grid.artHeight); },
    prepare(frame) { frame.draw(material, output); },
    render(frame: PixelArtFrame) {
      frame.draw(material, output);
      frame.uniforms.graded.value = output.texture;
    },
    dispose() { material.dispose(); output.dispose(); },
  };
  update();
  return {
    stage, uniforms,
    configure(options: AtmosphereOptions) { Object.assign(settings, options); update(); },
    setNight(value: number) { night = THREE.MathUtils.clamp(finite(value), 0, 1); update(); },
    /**
     * This frame's sky: the unit direction of the painted sun, the sky's horizon colours toward and away from it (display
     * sRGB 0-1), and how much of a sun glow the hour has (0 at night).
     */
    setSky(sun: THREE.Vector3, toward: THREE.Color, away: THREE.Color, glow: number) {
      uniforms.atmosphereSun.value.copy(sun);
      if (!(uniforms.atmosphereSun.value.lengthSq() > 1e-12)) uniforms.atmosphereSun.value.set(0, 1, 0);
      uniforms.atmosphereSun.value.normalize();
      displayToOklab(toward.r, toward.g, toward.b, uniforms.atmosphereToward.value);
      displayToOklab(away.r, away.g, away.b, uniforms.atmosphereAway.value);
      uniforms.atmosphereShape.value.w = THREE.MathUtils.clamp(finite(glow), 0, 1);
    },
  };
}

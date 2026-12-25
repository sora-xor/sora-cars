import * as THREE from 'three';
import { MIST_HEIGHT } from './light-fog';

/**
 * Street lamps in wet air (round 26, LIGHT): each visible lamp head is a small white-hot core (the lens, never under a
 * pixel and a half across so it cannot sparkle) inside a tight warm halo, the light its own lamp scatters in the
 * droplets round it. One instanced draw of camera-facing quads, additive in the HDR world before the tone map, depth
 * tested (a tower in front hides its lamp) and dimmed by the same haze the fog applies. The pipeline's bloom adds the
 * lens's own glare on top; this is the air's.
 *
 * Cost: one draw, 40 instances, about (2 x halo radius)^2 of screen per lamp; a few ALU per covered pixel.
 */
export const MAX_HALOS = 40;
/**
 * The halo's reach (m) near the camera and its most (beyond it the profile is nothing); the lens's radius (m). The wide
 * glow's width is HALO_ANGLE of the lamp's distance (the droplets' forward lobe holds its angle, so a far lamp's glow is
 * wider in metres) and never under HALO_WIDE.
 */
const HALO_REACH = 2.6, HALO_REACH_MAX = 7, LENS_RADIUS = 0.2, HALO_ANGLE = 0.022, HALO_WIDE = 0.9;
/**
 * The wide glow past HALO_WIDE (lamps beyond about 41 m): its coefficient times (HALO_WIDE / width) to this power. At 2
 * its energy is held as it widens (its radiance falls with the area it spreads over), so the overlapping skirts of a far
 * row of lamps no longer sum into one orange band (critique 3's B7, tokyo:0:0.62); the lens and the tight shell keep
 * theirs, and nearer lamps are unchanged. 0 holds the coefficient, its radiance (the merged round's halos).
 */
export const HALO_SKIRT_FALL = 2;
/** The street lamp's intensity (cd) at which the lens and halo take their authored radiance. */
const LAMP_REFERENCE = 500;
/**
 * The real picture's added light (halos, stars, rain): its colour added to the frame, the frame's alpha kept. The world
 * buffer carries 1 - gloss in its alpha (the reflections read it); three's AdditiveBlending (SRC_ALPHA, ONE on all four
 * channels) added each quad's alpha 1 there, so a halo's whole rectangle erased the wet road's reflections behind it.
 */
export const ADD_LIGHT_KEEP_ALPHA = {
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
} as const;

export class RealHalos {
  private readonly at = new Float32Array(MAX_HALOS * 4);
  private readonly attribute = new THREE.InstancedBufferAttribute(this.at, 4);
  private readonly geometry = new THREE.InstancedBufferGeometry();
  readonly uniforms = {
    haloColour: { value: new THREE.Color() },
    haloCore: { value: 40 },
    haloGain: { value: 1 },
    haloCity: { value: 0 },
    haloFog: { value: 0 },
    haloMist: { value: 0 },
    haloAir: { value: new THREE.Color() },
    haloPixels: { value: 800 },
    haloSkirtFall: { value: HALO_SKIRT_FALL },
  };
  readonly mesh: THREE.Mesh;

  constructor() {
    const quad = new THREE.PlaneGeometry(2, 2);
    this.geometry.index = quad.index;
    this.geometry.setAttribute('position', quad.getAttribute('position'));
    this.attribute.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('haloAt', this.attribute);
    this.geometry.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      name: 'Real lamp halos', uniforms: this.uniforms,
      transparent: true, depthWrite: false, depthTest: true, ...ADD_LIGHT_KEEP_ALPHA, fog: false, toneMapped: false,
      vertexShader: /* glsl */ `
        attribute vec4 haloAt;
        uniform float haloPixels, haloFog, haloMist, haloSkirtFall;
        varying vec2 vOffset;
        varying float vWeight, vCore, vUnresolved, vWide, vSkirt, vReach, vThrough;
        void main() {
          vec4 view = viewMatrix * vec4(haloAt.xyz, 1.);
          float distance = length(view.xyz);
          // Drawn a little in front of the lamp, so its own housing never cuts the halo.
          view.xyz *= max(distance - .6, .1) / max(distance, 1e-3);
          // The lens never under 1.5 pixels across (energy kept: radiance falls with the area it grows by). A pixel's
          // size in metres goes with the depth along the view axis (the projection's), not the radial distance.
          float pixelMetres = max(-view.z, .1) / haloPixels;
          vCore = max(${LENS_RADIUS.toFixed(3)}, .75 * pixelMetres);
          vWide = max(${HALO_WIDE.toFixed(2)}, distance * ${HALO_ANGLE.toFixed(3)});
          vSkirt = pow(${HALO_WIDE.toFixed(2)} / vWide, haloSkirtFall);
          float reach = clamp(max(vWide * 3., vCore * 3.), ${HALO_REACH.toFixed(2)}, ${HALO_REACH_MAX.toFixed(1)});
          vReach = reach;
          vOffset = position.xy * reach;
          view.xy += vOffset;
          // Once the cast fixture spans several pixels its own curved glass
          // supplies the core. A white billboard here would cover the housing.
          vUnresolved = 1. - smoothstep(3., 8., ${(2 * LENS_RADIUS).toFixed(3)} / pixelMetres);
          // Only the air between the glass and the lens scatters. At
          // close range a full billboard veils the entire fixture.
          vWeight = haloAt.w * smoothstep(0., 7., distance);
          // The same air as the fog between the lamp and the camera: the haze and the ground mist (real/light-fog.ts).
          float rise = max((haloAt.y - cameraPosition.y) / ${MIST_HEIGHT.toFixed(1)}, -3.);
          float path = abs(rise) > 1e-3 ? (1. - exp(-rise)) / rise : 1. - .5 * rise;
          vThrough = exp(-pow(haloFog * distance, 2.) - haloMist * distance * path);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 haloColour, haloAir;
        uniform float haloCore, haloGain, haloCity;
        varying vec2 vOffset;
        varying float vWeight, vCore, vUnresolved, vWide, vSkirt, vReach, vThrough;
        void main() {
          float r = length(vOffset);
          // The lens: a disc of constant radiance whose energy is kept as it widens to a pixel and a half.
          float lens = (1. - smoothstep(vCore * .7, vCore, r)) * haloCore * vUnresolved * pow(${LENS_RADIUS.toFixed(3)} / vCore, 2.);
          // The wet air's forward scatter: a tight bright shell and a soft wider glow, gone by the reach. The glow widens
          // with the lamp's distance (the droplets' forward lobe holds its angle), its radiance falling as it does
          // (vSkirt), so the overlapping skirts of a far row do not pile into a band.
          float shell = exp(-r / .32) * .8 + exp(-r / vWide) * .24 * vSkirt;
          // Forward spill at the bottom of a resolved shade. Keep the
          // housing clear and taper it away before adjacent halos meet.
          float below = max(0., -vOffset.y);
          float slit = abs(vOffset.x) / (.16 + .46 * below);
          shell += (1. - vUnresolved) * 1.56 * smoothstep(.09, .33, below)
            * exp(-1.97 * below - slit * slit);
          shell *= 1. - smoothstep(vReach * .6, vReach, r);
          // Lens: white-hot (the sodium's colour saturates toward white), the halo the lamp's own colour.
          vec3 hot = mix(haloColour, vec3(1.), .35);
          vec3 light = (hot * lens + haloColour * shell * haloGain) * vWeight * vThrough;
          // At night on the long Tokyo avenues, keep a small amber corona
          // around each distant bulb as its shade falls below pixel size.
          // Limit it to the inner halo so adjacent lamps remain separate.
          float corona = exp(-4.8 * r / vCore) + .16 * exp(-2.8 * r / vWide) * vSkirt;
          light += haloColour * haloCity * haloGain * vUnresolved * corona * 11. * vWeight * vThrough;
          gl_FragColor = vec4(light, 1.);
        }`,
    });
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.name = 'Real lamp halos';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
  }

  /**
   * This frame's lamps: their lens centres (nearest first), the lamp colour at unit luminance, the lamps' intensity
   * (cd), the halo share of the mood (wet air more) and the fog density.
   */
  update(heads: readonly THREE.Vector3[], colour: THREE.Color, intensity: number, halo: number, fogDensity: number,
    _air: readonly number[], pixelsPerRadian?: number, mistAtCamera = 0): void {
    const count = Math.min(heads.length, MAX_HALOS);
    for (let i = 0; i < count; i++) {
      const head = heads[i]!;
      this.at[i * 4] = head.x; this.at[i * 4 + 1] = head.y; this.at[i * 4 + 2] = head.z; this.at[i * 4 + 3] = 1;
    }
    this.geometry.instanceCount = count;
    this.attribute.needsUpdate = true;
    this.attribute.clearUpdateRanges(); this.attribute.addUpdateRange(0, count * 4);
    const u = this.uniforms;
    u.haloColour.value.copy(colour);
    // The lens: ~40 scene-linear at the night's 500 cd (well over the tone map's white: white-hot).
    u.haloCore.value = 40 * intensity / LAMP_REFERENCE;
    u.haloGain.value = 0.35 * halo * intensity / LAMP_REFERENCE;
    u.haloFog.value = fogDensity;
    u.haloMist.value = mistAtCamera;
    if (pixelsPerRadian) u.haloPixels.value = pixelsPerRadian;
  }

  /** Pixels per metre at one metre: the render's height over its vertical field of view (radians). */
  setResolution(height: number, fovDegrees: number): void {
    this.uniforms.haloPixels.value = height / (2 * Math.tan(THREE.MathUtils.degToRad(fovDegrees) / 2));
  }

  dispose(): void { this.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

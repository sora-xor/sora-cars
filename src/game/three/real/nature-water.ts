import * as THREE from 'three';
import { isRealPicture } from '../graphics';
import { decorateRealGloss } from './gloss';
import { realOptions } from './options';
import { REAL_GROUND_GLSL, shareRealGroundUniforms } from './road-glsl';

/**
 * The real picture's open water (round 26, NATURE): the palace moats, the canals and rivers, Yokohama's harbour basin
 * at the quays and the ponds of the old capitals, all drawn with the period city's one water material
 * (`period-city/materials.ts`), which this decorates in the real picture only.
 *
 * - Gloss: the water tells PIPELINE it is nearly a mirror (`water` in the HDR alpha), so the screen-space
 *   reflections carry the city's lamps and windows across it, smeared down the vertical roughness pyramid into the
 *   long columns of a harbour at night.
 * - Wind ripples: three bands of drifting noise slopes (0.35, 1.1 and 3.2 m) bend the shading normal, each faded out
 *   where a pixel spans more water than its wavelength (its slope then goes into roughness), so nothing sparkles or
 *   crawls at a distance or at speed.
 * - Rain rings: ROAD's world-anchored rings (`real/road-glsl.ts`, the same field PIPELINE's reflection rays bend by),
 *   so the lit ripples and the reflected ones match.
 */
export const waterOptions = realOptions('nature', {
  /** Gloss of calm water (0-1, HDR alpha 1 - gloss). */
  water: .88,
  /**
   * Wind ripple slope (1 = a light breeze on a moat). Round 27: .45, the still air of an autumn evening: at 1 the ripples
   * too small to draw roughened the whole mirror, so Nara's Sarusawa pond and Aizu's moat read as flat grey sheets with
   * no bank in them.
   */
  waterWind: .45,
  /** Darkening of the water's own colour (deep water scatters little back). */
  waterBody: .55,
});

const waterUniforms = {
  natureWaterGloss: { value: .88 },
  natureWaterWind: { value: .45 },
  natureWaterBody: { value: .55 },
};

/** Pulls the live options into the shared uniforms (once a frame, from `updateRealNature`). */
export function updateRealWater(): void {
  const o = waterOptions;
  waterUniforms.natureWaterGloss.value = THREE.MathUtils.clamp(o.water!, 0, 1);
  waterUniforms.natureWaterWind.value = Math.max(0, o.waterWind!);
  waterUniforms.natureWaterBody.value = THREE.MathUtils.clamp(o.waterBody!, 0, 1);
}

const WATER_GLSL = /* glsl */ `
uniform float natureWaterGloss;
uniform float natureWaterWind;
uniform float natureWaterBody;
varying vec3 vNatureWaterWorld;
// Wind ripples: drifting value-noise slopes in three bands; .z the share of slope the pixel cannot resolve.
vec3 natureWaterWindSlope(vec2 q, float footprint) {
  vec2 drift = vec2(.92, .39) * soraRealTime;
  vec2 g = vec2(0.);
  float lost = 0.;
  float keepFine = soraRGKeep(footprint, .35), keepMid = soraRGKeep(footprint, 1.1), keepBroad = soraRGKeep(footprint, 3.2);
  if (keepFine > 0.) g += soraRGNoiseGradient(q / .35 + drift * 1.9 + vec2(3.1, 7.4)) * (.012 / .35) * keepFine;
  if (keepMid > 0.) g += soraRGNoiseGradient(q / 1.1 + drift * .8 + vec2(-21.7, 4.9)) * (.03 / 1.1) * keepMid;
  if (keepBroad > 0.) g += soraRGNoiseGradient(q / 3.2 + drift * .35 + vec2(11.3, -30.2)) * (.06 / 3.2) * keepBroad;
  lost = (1. - keepFine) * .4 + (1. - keepMid) * .35 + (1. - keepBroad) * .25;
  return vec3(g * natureWaterWind, lost * natureWaterWind);
}
`;

const decorated = new WeakSet<THREE.Material>();

/**
 * Decorates the period city's water material for the real picture (a no-op elsewhere, or a second time). Chains the
 * material's own hooks; call it before the material first renders.
 */
export function decorateRealWater(material: THREE.Material | undefined): boolean {
  if (!isRealPicture() || !(material instanceof THREE.MeshStandardMaterial) || decorated.has(material)) return false;
  decorated.add(material);
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  const baseKey = previousKey === THREE.Material.prototype.customProgramCacheKey ? () => previous.toString() : () => previousKey.call(material);
  material.roughness = .05;
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shareRealGroundUniforms(shader);
    Object.assign(shader.uniforms, waterUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNatureWaterWorld;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  vNatureWaterWorld = (modelMatrix * vec4(transformed, 1.)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      // PIPELINE's gloss helper declares (and binds) soraRealSsrOn itself.
      .replace('#include <common>', `#include <common>\n${REAL_GROUND_GLSL.replace('uniform float soraRealSsrOn;', '')}\n${WATER_GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= 1. - natureWaterBody;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  float natureWaterLost = 0.;
  {
    // The water is level: its normal is world up, bent by the ripples' slopes (world XZ).
    vec2 natureQ = vNatureWaterWorld.xz;
    float natureFoot = max(max(fwidth(natureQ.x), fwidth(natureQ.y)), 1e-4);
    vec3 natureWind = natureWaterWindSlope(natureQ, natureFoot);
    vec3 natureRings = soraRealRipples(natureQ, natureFoot);
    vec2 natureSlope = natureWind.xy + natureRings.xy;
    natureWaterLost = clamp(natureWind.z + natureRings.z * .5, 0., 1.);
    normal = normalize((viewMatrix * vec4(normalize(vec3(-natureSlope.x, 1., -natureSlope.y)), 0.)).xyz);
    // Ripples too small to draw roughen the water's mirror instead of sparkling.
    roughnessFactor = mix(roughnessFactor, .14, natureWaterLost);
  }`)
      // Water's own Fresnel (F0 .02, IOR 1.33), as the pipeline's reflections take it, not a dielectric's .04.
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  material.specularColor = vec3(.02);
  material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);`);
  };
  material.customProgramCacheKey = () => `${baseKey()}:r26-nature-water-v3`;
  decorateRealGloss(material, 'natureWaterGloss * (1. - .35 * natureWaterLost)');
  material.needsUpdate = true;
  return true;
}

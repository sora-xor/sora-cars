import * as THREE from 'three';
import { isRealPicture } from '../graphics';
import { decorateRealGloss } from './gloss';
import { natureUniforms } from './nature-trees';
import { realOptions } from './options';

/**
 * The real picture's fallen leaves on the roads and walkways (round 26, NATURE): the period city's leaf squares
 * (`period-city/materials.ts` fallenLeafMaterial, cut to a maple leaf by its shader), which painted them in their
 * fresh colours like decals. A leaf on the road has lain there: darker and duller than one on the tree, its lobes
 * curled at the edges (a dark rim where they lift off the asphalt and shade it), and in the rain wet, dark and glossy
 * (LIGHT's wetness through the nature uniforms). Decorated in the real picture only.
 */
export const litterOptions = realOptions('nature', {
  /** Brightness of a fallen leaf against a fresh one (linear, 0-1). */
  litterTone: .62,
  /** Share of the colour kept (the rest goes to its grey). */
  litterColour: .8,
});

const litterUniforms = {
  natureLitterTone: { value: .62 },
  natureLitterColour: { value: .8 },
};

/** Pulls the live options into the uniforms (once a frame, from `updateRealNature`). */
export function updateRealLitter(): void {
  litterUniforms.natureLitterTone.value = THREE.MathUtils.clamp(litterOptions.litterTone!, 0, 1.5);
  litterUniforms.natureLitterColour.value = THREE.MathUtils.clamp(litterOptions.litterColour!, 0, 1);
}

/**
 * The fragment code (after the leaf's own colour and outline, which declare `vLeaf` and `mapleLeaf`). The outline
 * discards, and screen derivatives after a discard are undefined at the cut edge (driver-dependent rim shading, Codex
 * review1 #21), so the leaf's span is taken before the outline (`LITTER_SPAN_GLSL`) and only read here.
 */
export const LITTER_GLSL = /* glsl */ `
  {
    vec2 natureLeaf = mapleLeaf(vLeaf);
    float natureSpan = natureLitterSpan;
    // The curled rim: the lobes' last few percent lift off the road and shade it (only while the rim spans a pixel).
    float natureRim = (1. - smoothstep(0., max(.05, natureSpan * 1.5), natureLeaf.x)) * (1. - smoothstep(.06, .14, natureSpan));
    vec3 natureColour = diffuseColor.rgb;
    float natureGrey = dot(natureColour, vec3(.299, .587, .114));
    diffuseColor.rgb = mix(vec3(natureGrey), natureColour, natureLitterColour) * natureLitterTone * (1. - .45 * natureRim);
    // Wet leaves: darker (water fills the leaf), smoother.
    diffuseColor.rgb *= 1. - .3 * natureWet;
  }`;

/** The leaf's screen span, taken before the base shader's outline discard (inserted ahead of `<color_fragment>`). */
export const LITTER_SPAN_GLSL = 'float natureLitterSpan = max(fwidth(vLeaf.x), fwidth(vLeaf.y));';

const decorated = new WeakSet<THREE.Material>();

/** Decorates the period city's fallen-leaf material for the real picture (a no-op elsewhere, or a second time). */
export function decorateRealLitter(material: THREE.Material | undefined): boolean {
  if (!isRealPicture() || !(material instanceof THREE.MeshStandardMaterial) || decorated.has(material)) return false;
  decorated.add(material);
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  const baseKey = previousKey === THREE.Material.prototype.customProgramCacheKey ? () => previous.toString() : () => previousKey.call(material);
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    Object.assign(shader.uniforms, litterUniforms, { natureWet: natureUniforms.natureWet });
    if (!shader.fragmentShader.includes('mapleLeaf(') || !shader.fragmentShader.includes('#include <roughnessmap_fragment>')
      || !shader.fragmentShader.includes('#include <color_fragment>'))
      throw new Error('decorateRealLitter: not the period city\'s fallen-leaf material');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float natureLitterTone;\nuniform float natureLitterColour;\nuniform float natureWet;\nvoid main() {')
      .replace('#include <color_fragment>', `${LITTER_SPAN_GLSL}\n#include <color_fragment>`)
      .replace('#include <roughnessmap_fragment>', `${LITTER_GLSL}\n#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .3, natureWet);`);
  };
  material.customProgramCacheKey = () => `${baseKey()}:r26-nature-litter-v2`;
  // A wet leaf is glossy as the wet road round it is, a little less (its film is thinner).
  decorateRealGloss(material, '.55 * natureWet');
  material.needsUpdate = true;
  return true;
}

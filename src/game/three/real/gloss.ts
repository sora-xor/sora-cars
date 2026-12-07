import * as THREE from 'three';
import { isRealPicture } from '../graphics';

/**
 * How reflective an opaque world surface is, told to the real picture's pipeline through the HDR target's alpha.
 *
 * In the real picture a decorated material writes `1.0 - gloss` into `gl_FragColor.a`, where gloss runs from 0 (matte)
 * to 1 (mirror-wet film). Undecorated opaque materials write 1 (matte), so everything nobody touched is matte.
 * The pipeline's screen-space reflections read the gloss and add the reflected radiance with Fresnel ONCE; so that the
 * film is never reflected twice, the helper also removes `gloss * soraRealSsrOn` of the material's own environment
 * specular (and clearcoat environment specular), which the pipeline then replaces by the traced hit or its fallback.
 */

/** 1 while the pipeline's screen-space reflections run (the pass sets it each frame), else 0: materials keep their env. */
export const realSsrOn: THREE.IUniform<number> = { value: 0 };

const LIGHTS_END = '#include <lights_fragment_end>';
const OPAQUE = '#include <opaque_fragment>';
const DITHERING = '#include <dithering_fragment>';

/**
 * Pure source transform (exported for tests): the fragment shader with the gloss computed from `glsl` and written to
 * alpha. Throws if the shader has no `opaque_fragment` (not a three.js built-in layout).
 */
export function realGlossFragment(fragmentShader: string, glsl: string): string {
  if (!fragmentShader.includes(OPAQUE)) throw new Error('decorateRealGloss: the material has no #include <opaque_fragment>');
  const compute = `soraRealGloss = clamp(float(${glsl}), 0.0, 1.0);`;
  const removeEnvironment = [
    'reflectedLight.indirectSpecular *= 1.0 - soraRealGloss * soraRealSsrOn;',
    '#if defined( USE_CLEARCOAT )',
    '  clearcoatSpecularIndirect *= 1.0 - soraRealGloss * soraRealSsrOn;',
    '#endif',
  ].join('\n');
  let source = 'uniform float soraRealSsrOn;\nfloat soraRealGloss = 0.0;\n' + fragmentShader;
  source = source.includes(LIGHTS_END)
    ? source.replace(LIGHTS_END, `${LIGHTS_END}\n${compute}\n${removeEnvironment}`)
    : source.replace(OPAQUE, `${compute}\n${OPAQUE}`);
  // Written after the last built-in chunk, so premultiplied alpha, fog and dithering never see the gloss as opacity.
  const write = 'gl_FragColor.a = 1.0 - soraRealGloss;';
  return source.includes(DITHERING) ? source.replace(DITHERING, `${DITHERING}\n${write}`) : source.replace(OPAQUE, `${OPAQUE}\n${write}`);
}

/** Cache-key suffix for one gloss expression (exported for tests). */
export function realGlossKey(glsl: string): string { return `sora-real-gloss-v1:${glsl}`; }

const decorated = new WeakMap<THREE.Material, string>();

/**
 * Makes an opaque world material tell the real picture how glossy it is. `glsl` is a GLSL float expression evaluated
 * after `#include <lights_fragment_end>` (every material input, `material.roughness`, your varyings and uniforms are in
 * scope), or just before `opaque_fragment` in materials without lights. Chains the material's existing
 * `onBeforeCompile` and `customProgramCacheKey`; call it AFTER the other decorators. Does nothing (returns false) outside
 * the real picture, for transparent materials (their alpha is opacity) and for a second call on the same material.
 */
export function decorateRealGloss(material: THREE.Material, glsl: string): boolean {
  if (!isRealPicture() || material.transparent || decorated.has(material)) return false;
  decorated.set(material, glsl);
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  // Three's default key reads this.onBeforeCompile; capture the original hook while evaluating authored keys at call time.
  const baseKey = previousKey === THREE.Material.prototype.customProgramCacheKey
    ? () => previous.toString() : () => previousKey.call(material);
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.soraRealSsrOn = realSsrOn;
    shader.fragmentShader = realGlossFragment(shader.fragmentShader, glsl);
  };
  material.customProgramCacheKey = () => `${baseKey()}:${realGlossKey(glsl)}`;
  material.needsUpdate = true;
  return true;
}

/** The gloss expression a material was decorated with, or undefined. */
export function realGlossOf(material: THREE.Material): string | undefined { return decorated.get(material); }

import * as THREE from 'three';
import { photoCourse } from './photo-course';

/**
 * Station squares and drives beside the course. The city builds them in its grass and soil material with a grey tint,
 * so a forecourt was a scan of a forest floor: one even, near-black brown under crisp white lines. On the photographed
 * courses the grey faces become what they are, twenty-year-old asphalt: the binder has bleached off the stones and left
 * a pale warm grey, traffic has polished some of it, engines have dripped where cars wait, and it has cracked.
 *
 * The mask is the tint itself: asphalt is painted neutral, every soil, moss and lawn is not. Those keep the scan.
 */
export const WORN_ASPHALT_GLSL = /* glsl */ `
uniform float soraAsphaltPhoto;
float waHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float waNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(waHash(i), waHash(i + vec2(1., 0.)), u.x), mix(waHash(i + vec2(0., 1.)), waHash(i + vec2(1.)), u.x), u.y);
}
float waMask(vec3 tint) {
  float top = max(tint.r, max(tint.g, tint.b)), low = min(tint.r, min(tint.g, tint.b));
  return soraAsphaltPhoto * (1. - smoothstep(.16, .2, (top - low) / max(top, 1e-4))) * smoothstep(.05, .09, top) * (1. - smoothstep(.45, .6, top));
}
// Linear albedo in rgb, how freshly soaked with oil in a. Each octave rests at its mean once it is finer than the pixel.
vec4 waSurface(vec2 at, float texel) {
  float broad = waNoise(at * .13 + 4.7), middle = waNoise(at * .61 + 19.3);
  float hand = mix(.5, waNoise(at * 3.7), 1. - smoothstep(.12, .3, texel));
  float stones = mix(.5, waNoise(at * 71.), 1. - smoothstep(.005, .015, texel));
  float light = .118 * (.74 + .3 * broad + .2 * middle + .12 * hand) * (.82 + .36 * stones);
  // Oil where cars stand: one soaked spot in some three-metre cells, ragged, darkest in the middle.
  vec2 bay = at / 3.1, cell = floor(bay);
  float seed = waHash(cell + 11.), spot = length((fract(bay) - .3 - .4 * vec2(waHash(cell + 3.), waHash(cell + 7.))) * 3.1);
  float oil = step(.62, seed) * (1. - smoothstep(.06, .3 + .4 * seed, spot + .34 * (hand - .5) + .2 * (middle - .5)));
  // Cracks follow the meeting of two broad fields, thin and broken, and close to nothing once a pixel is wider.
  float field = waNoise(at * .37 + 2.3 * vec2(middle, broad)) - .5;
  float crack = (1. - smoothstep(.006, .01 + .5 * texel, abs(field))) * smoothstep(.4, .62, hand * .5 + broad * .5)
    * clamp(.018 / max(texel, .018), .12, 1.);
  light *= (1. - .62 * oil) * (1. - .6 * crack);
  return vec4(light * mix(vec3(1.05, 1., .925), vec3(.98, 1., 1.04), broad * .5 + oil * .4), oil);
}`;

/** `wetness`: a GLSL expression for the rain on it, 0 to 1. Chained after the material's own edits. */
export function wearAsphalt(material: THREE.Material, wetness = '0.'): void {
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  const base = previousKey === THREE.Material.prototype.customProgramCacheKey ? () => previous.toString() : () => previousKey.call(material);
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(material, shader, renderer);
    shader.uniforms.soraAsphaltPhoto = photoCourse;
    const swap = (from: string, to: string) => {
      if (!shader.fragmentShader.includes(from)) throw new Error(`Worn asphalt: ${from} is not in the ground shader`);
      shader.fragmentShader = shader.fragmentShader.replace(from, () => to);
    };
    swap('void main() {', `${WORN_ASPHALT_GLSL}\nvoid main() {`);
    // The tint decides, and it is lost once the scan has multiplied it.
    swap('#include <color_fragment>', /* glsl */ `#include <color_fragment>
  float waShare = 0., waRain = 0.;
  #ifdef USE_COLOR
    waShare = waMask(vColor.rgb);
  #endif
  vec3 waWorld = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz;
  float waTexel = max(length(dFdx(waWorld.xz)), length(dFdy(waWorld.xz)));
  if (waShare > .001) {
    vec4 waLook = waSurface(waWorld.xz, waTexel);
    waRain = clamp(${wetness}, 0., 1.);
    diffuseColor.rgb = mix(diffuseColor.rgb, waLook.rgb * (1. - .46 * waRain), waShare);
    waRain = max(waRain, .35 * waLook.a);
  }`);
    swap('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, mix(.93, .42, waRain), waShare);`);
    // The scan's twigs and clods must not catch the light on flat tarmac.
    swap('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize(mix(normal, nonPerturbedNormal, .9 * waShare));`);
  };
  material.customProgramCacheKey = () => `${base()}:worn-asphalt-1`;
}

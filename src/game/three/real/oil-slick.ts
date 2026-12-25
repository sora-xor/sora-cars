import * as THREE from 'three';
import { photoCourse } from './photo-course';

/**
 * The race's oil hazard on the photographed courses. Its mesh, and so where a tyre loses grip, is untouched: this only
 * changes what the film looks like inside it. As shipped it is one even coat over a perfect oval, which on dry tarmac
 * reads as a painted disc. Spilt oil soaks in as a dark, ragged stain; where it lies thick it pools glossy, drawn out
 * along the road by the tyres that crossed it, and at the pools' thin edges the reflection takes a faint colour.
 */
const OIL_NOISE = /* glsl */ `
uniform float oilPhoto, oilWet, oilSheenGain;
float oilHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float oilNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(oilHash(i), oilHash(i + vec2(1., 0.)), u.x), mix(oilHash(i + vec2(0., 1.)), oilHash(i + vec2(1.)), u.x), u.y);
}
`;

const OIL_POOL = /* glsl */ `#include <map_fragment>
  // Road metres: across the lane, along it. Each octave rests at its mean once it is finer than the pixel.
  vec2 oilAt = vMapUv * 3., oilStep = fwidth(oilAt);
  float oilNear = 1. - smoothstep(.15, .5, max(oilStep.x * 4.3, oilStep.y * 1.7));
  float oilWide = oilNoise(oilAt * vec2(1.3, .47)), oilFine = mix(.5, oilNoise(oilAt * vec2(4.3, 1.7) + 7.), oilNear);
  float oilDrag = mix(.5, oilNoise(vec2(oilAt.x * 5.3 + 1.1 * oilWide, oilAt.y * .19) + 19.), 1. - smoothstep(.2, .7, oilStep.x * 5.3));
  // Ragged inward only, so the stain never lies about where the slick ends.
  float oilStain = smoothstep(0., .04, oilCoverage) * smoothstep(.0, .34, oilCoverage + .52 * (oilWide - .5) + .3 * (oilDrag - .5) + .16 * (oilFine - .5));
  float oilGrain = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
  // It stands in the ruts it was dragged along, and the tips of the chippings break its surface.
  float oilPool = smoothstep(.52, .86, .3 * oilCoverage + .24 * oilWide + .5 * oilDrag + .16 * oilFine)
    * (1. - .45 * smoothstep(.02, .06, oilGrain) * oilNear) * oilStain;
  vec3 oilSoaked = mix(oilGrain * vec3(.56, .5, .44), vec3(.0065, .006, .0055), oilPool);
  diffuseColor.rgb = mix(diffuseColor.rgb, oilSoaked, oilPhoto);`;

/** The floating film's reflection, by day and at night. */
export const OIL_SHEEN = { day: 1.3, night: 9 } as const;

/**
 * On a road under water the oil floats: the slick stays wet, stiller and darker than the road round it, with interference
 * colours where the film thins. Drawn as asphalt it had wiped the water's gloss, and left a dry grey oval in the rain.
 */
const wetFilm = { value: 0 }, sheenGain = { value: 1.3 };
const OIL_FLOAT = /* glsl */ `
  // Bands follow the film's thickness: from the rim in, drawn out along the road and stirred by the rain.
  float oilBreak = 0.;
  vec3 oilBands = vec3(.5);
  if (oilWet > 0.) {
    vec2 floatAt = vMapUv * 3., floatStep = fwidth(floatAt);
    float swirl = oilNoise(floatAt * vec2(1.1, .52) + 3.), curl = mix(.5, oilNoise(floatAt * vec2(3.1, 1.3) + 2.2 * swirl), 1. - smoothstep(.15, .5, max(floatStep.x * 3.1, floatStep.y * 1.3)));
    float oilDepth = oilCoverage * .8 + .75 * swirl + .34 * curl;
    oilBreak = smoothstep(.02, .3, oilCoverage + .42 * (swirl - .5) + .2 * (curl - .5)) * smoothstep(0., .05, oilCoverage);
    // Two reflections a wavelength's fraction apart: pale at first, then straw, magenta, blue and green as it thickens.
    vec3 phase = oilDepth * 2.3 * vec3(.83, 1., 1.21);
    oilBands = mix(vec3(.5), .5 - .5 * cos(6.2832 * phase), exp2(-.6 * oilDepth));
    // Rain beats some water into it. That scatters a little of the headlamps' light back, or the slick hides at night.
    diffuseColor.rgb = mix(diffuseColor.rgb, .004 + .105 * oilBands * oilBands, oilWet);
  }`;

/**
 * Follow the road's film (`wetness` as the road reads it, 0 dry .. 1 soaked) and the sky's light (`daylight`, 0 .. 1). The
 * photographed courses keep their own slick. The sheen gains as the sky dims: true to scale it could not be seen at night.
 */
export function setOilSlickWet(material: THREE.MeshPhysicalMaterial, wetness: number, daylight = 1): void {
  sheenGain.value = THREE.MathUtils.lerp(OIL_SHEEN.night, OIL_SHEEN.day, THREE.MathUtils.clamp(daylight, 0, 1));
  wetFilm.value = THREE.MathUtils.smoothstep(wetness, .5, .8) * (1 - photoCourse.value);
  // The HDR target's alpha is the road's roughness: floating oil smooths it, where asphalt had replaced it.
  material.blending = wetFilm.value > .5 ? THREE.CustomBlending : THREE.NormalBlending;
  material.blendSrc = THREE.SrcAlphaFactor; material.blendDst = THREE.OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = THREE.ZeroFactor; material.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
}

/** The world's own film shader stays the other branch: at 0 every term below is the shipped one. */
export function decorateOilSlick(material: THREE.MeshPhysicalMaterial): void {
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms.oilPhoto = photoCourse; shader.uniforms.oilWet = wetFilm; shader.uniforms.oilSheenGain = sheenGain;
    const swap = (from: string, to: string) => {
      if (!shader.fragmentShader.includes(from)) throw Error(`Oil slick: ${from} is not in the film shader`);
      shader.fragmentShader = shader.fragmentShader.replace(from, () => to);
    };
    swap('void main() {', `${OIL_NOISE}\nvoid main() {`);
    swap('#include <map_fragment>', OIL_POOL + OIL_FLOAT);
    swap('diffuseColor.a *= smoothstep(0.0, 0.14, oilCoverage);',
      'diffuseColor.a = mix(diffuseColor.a * smoothstep(0.0, 0.14, oilCoverage), oilStain * mix(.66, .96, oilPool), oilPhoto);\n'
      + '  diffuseColor.a = mix(diffuseColor.a, .52 * oilBreak, oilWet);');
    swap('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, mix(.7, .2, oilPool), oilPhoto);`);
    // Soaked tarmac keeps its grain and barely shines; only the standing oil carries a coat.
    swap('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  material.clearcoat *= mix(1., mix(.03, .72, oilPool), oilPhoto);
  material.clearcoatRoughness = mix(material.clearcoatRoughness, mix(.5, .17, oilPool), oilPhoto);
  material.clearcoat = mix(material.clearcoat, 1., oilWet);
  material.clearcoatRoughness = mix(material.clearcoatRoughness, .11, oilWet);`);
    swap('#include <lights_fragment_end>', `#include <lights_fragment_end>
  {
    float oilThin = 4. * oilPool * (1. - oilPool);
    vec3 oilHue = .5 + .5 * cos(6.2832 * (vec3(0., .33, .67) + 1.9 * oilWide + 1.3 * oilPool));
    vec3 oilSheen = mix(vec3(1.), .6 + .8 * oilHue, .34 * oilThin * oilPhoto);
    reflectedLight.directSpecular *= oilSheen; reflectedLight.indirectSpecular *= oilSheen;
    clearcoatSpecularDirect *= oilSheen; clearcoatSpecularIndirect *= oilSheen;
    if (oilWet > 0.) {
      // Brighter than nature's: the driver has to see it in time to steer round it.
      vec3 film = mix(vec3(1.), 2.1 * oilBands, .72) * oilSheenGain;
      clearcoatSpecularIndirect *= mix(vec3(1.), film, oilWet); clearcoatSpecularDirect *= mix(vec3(1.), film, oilWet);
      reflectedLight.directSpecular *= 1. - oilWet; reflectedLight.indirectSpecular *= 1. - oilWet;
    }
  }`);
  };
  material.customProgramCacheKey = () => `${key()}:oil-slick-3`;
}

import * as THREE from 'three';
import { photoCourse } from './photo-course';

/**
 * The ploughed banks beside Midnight Circuit's winter road. They are built in the city's grass and soil material, so
 * white paint over a forest-floor scan came out as a strip of dark, rough earth. On the photographed courses they are
 * what a plough leaves: broken lumps, grey with the road's grit where they have thawed, whiter where snow fell since.
 *
 * The mask is the banks' own paint. It is brighter than any other ground, even ground with fresh snow on it.
 */
export const PLOUGHED_SNOW_GLSL = /* glsl */ `
uniform float soraSnowPhoto;
float psHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float psNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(psHash(i), psHash(i + vec2(1., 0.)), u.x), mix(psHash(i + vec2(0., 1.)), psHash(i + vec2(1.)), u.x), u.y);
}
float psMask(vec3 tint) {
  return soraSnowPhoto * smoothstep(.872, .888, tint.b) * smoothstep(.72, .76, tint.r);
}
// The bank's lumps in metres. Each size rests at its mean once it is finer than the pixel.
float psLumps(vec2 at, float texel) {
  float clods = psNoise(at * 2.3 + 1.7 * psNoise(at * .9)), lumps = mix(.5, psNoise(at * 6.7 + 5.), 1. - smoothstep(.05, .14, texel));
  float crumbs = mix(.5, psNoise(at * 21.), 1. - smoothstep(.015, .045, texel));
  return .15 * clods + .09 * lumps * lumps + .014 * crumbs;
}`;

/** `wetness`: a GLSL expression for the rain on it, 0 to 1. Chained after the material's own edits. */
export function layPloughedSnow(material: THREE.Material, wetness = '0.'): void {
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  const base = previousKey === THREE.Material.prototype.customProgramCacheKey ? () => previous.toString() : () => previousKey.call(material);
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(material, shader, renderer);
    shader.uniforms.soraSnowPhoto = photoCourse;
    const swap = (from: string, to: string) => {
      if (!shader.fragmentShader.includes(from)) throw new Error(`Ploughed snow: ${from} is not in the ground shader`);
      shader.fragmentShader = shader.fragmentShader.replace(from, () => to);
    };
    swap('void main() {', `${PLOUGHED_SNOW_GLSL}\nvoid main() {`);
    swap('#include <color_fragment>', /* glsl */ `#include <color_fragment>
  float psShare = 0., psHeight = 0., psGrit = 0.;
  #ifdef USE_COLOR
    psShare = psMask(vColor.rgb);
  #endif
  vec3 psView = -vViewPosition, psWorld = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz;
  float psTexel = max(length(dFdx(psWorld.xz)), length(dFdy(psWorld.xz)));
  if (psShare > .001) {
    psHeight = psLumps(psWorld.xz, psTexel);
    float broad = psNoise(psWorld.xz * .43 + 8.), patchy = psNoise(psWorld.xz * 1.7 + 31.);
    // Grit shows on the cut sides and in the hollows, and in stretches where the bank has thawed back to it. The last
    // snow lies on the tops.
    float side = 1. - smoothstep(.72, .97, (vec4(normalize(vNormal), 0.) * viewMatrix).y);
    psGrit = clamp(.2 + .5 * side + 7. * (.11 - psHeight) + 1.1 * (broad - .5) + .7 * (patchy - .5), 0., 1.);
    float grains = mix(.5, psNoise(psWorld.xz * 63.), 1. - smoothstep(.006, .018, psTexel));
    vec3 snow = mix(vec3(.56, .575, .6), vec3(.13, .122, .112), psGrit * (.8 + .4 * grains));
    diffuseColor.rgb = mix(diffuseColor.rgb, snow, psShare);
  }`);
    swap('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, mix(.88, .56, clamp(${wetness}, 0., 1.) * (.4 + .6 * psGrit)), psShare);`);
    swap('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    // The lumps' own relief in place of the scan's twigs, from the height across the pixel (Mikkelsen's surface gradient).
    vec3 psX = dFdx(psView), psY = dFdy(psView);
    vec3 r1 = cross(psY, nonPerturbedNormal), r2 = cross(nonPerturbedNormal, psX);
    float area = dot(psX, r1);
    vec3 slope = sign(area) * (dFdx(psHeight) * r1 + dFdy(psHeight) * r2);
    vec3 lumpy = normalize(max(abs(area), 1e-9) * nonPerturbedNormal - slope);
    normal = normalize(mix(normal, lumpy, psShare));
  }`);
  };
  material.customProgramCacheKey = () => `${base()}:ploughed-snow-2`;
}

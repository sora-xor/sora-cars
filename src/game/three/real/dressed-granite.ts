import * as THREE from 'three';
import { photoCourse } from './photo-course';
import { rockPhoto } from './nature-terrain';

/**
 * Cut stone beside the photographed courses: Hakone's retaining walls and outcrops, the fences and landings along the
 * Daiya. It was a painting that carried its own light, so no street lamp, headlight or sunrise ever changed it. Here it
 * is wet andesite from a photograph, on blocks with chipped arrises and grime in the joints, and the scene lights it.
 *
 * The other courses keep the painted stone (\`painted\`, a GLSL function of the face's place, tint, position and normal).
 */
export const DRESSED_GRANITE_GLSL = /* glsl */ `
uniform float soraGranitePhoto;
uniform sampler2D soraRockMap, soraRockNormal;
varying vec2 dgTile;
varying vec3 dgWorld, dgFacing;
float dgHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float dgNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(dgHash(i), dgHash(i + vec2(1., 0.)), u.x), mix(dgHash(i + vec2(0., 1.)), dgHash(i + vec2(1.)), u.x), u.y);
}`;

/** The photograph's width on a block (m), and its mean, linear: it gives the tint its grain and keeps its tone. */
const TILE = 2.7, MEAN = .094;

/** \`wetness\`: a GLSL expression for the rain on it, 0 to 1. Chained after the material's own edits. */
export function dressGranite(material: THREE.Material, painted: { glsl: string; call: string; uniforms: Record<string, THREE.IUniform> }, wetness = '0.'): void {
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  const base = previousKey === THREE.Material.prototype.customProgramCacheKey ? () => previous.toString() : () => previousKey.call(material);
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(material, shader, renderer);
    const rock = rockPhoto();
    Object.assign(shader.uniforms, painted.uniforms, { soraGranitePhoto: photoCourse, soraRockMap: { value: rock.colour }, soraRockNormal: { value: rock.normal } });
    const swap = (stage: 'vertexShader' | 'fragmentShader', from: string, to: string) => {
      if (!shader[stage].includes(from)) throw new Error(`Dressed granite: ${from} is not in the stone shader`);
      shader[stage] = shader[stage].replace(from, () => to);
    };
    swap('vertexShader', 'void main() {', 'varying vec2 dgTile;\nvarying vec3 dgWorld, dgFacing;\nvoid main() {');
    swap('vertexShader', '#include <begin_vertex>', `#include <begin_vertex>
  dgTile = uv; dgFacing = mat3(modelMatrix) * normal; dgWorld = (modelMatrix * vec4(transformed, 1.)).xyz;`);
    swap('fragmentShader', 'void main() {', `${DRESSED_GRANITE_GLSL}\n${painted.glsl}
void main() {
  if (soraGranitePhoto < .5) { gl_FragColor = vec4(${painted.call}, 1.); return; }`);
    swap('fragmentShader', '#include <color_fragment>', /* glsl */ `#include <color_fragment>
  float dgRain = clamp(${wetness}, 0., 1.), dgSoak = 0.;
  vec3 dgN = normalize(dgFacing), dgRelief = dgN;
  {
    vec3 a = abs(dgN), dx = dFdx(dgWorld), dy = dFdy(dgWorld);
    float texel = max(length(dx), length(dy));
    // The photograph lies on whichever plane the face is nearest. Every block is cut from its own piece of it.
    vec3 right = a.y > .72 || a.z > a.x ? vec3(1., 0., 0.) : vec3(0., 0., 1.), up = a.y > .72 ? vec3(0., 0., 1.) : vec3(0., 1., 0.);
    float stone = dgHash(floor(vColor.rg * 911.) + .5);
    vec2 at = vec2(dot(dgWorld, right), dot(dgWorld, up)) / ${TILE.toFixed(1)} + vec2(stone, fract(stone * 17.3));
    vec2 atX = vec2(dot(dx, right), dot(dx, up)) / ${TILE.toFixed(1)}, atY = vec2(dot(dy, right), dot(dy, up)) / ${TILE.toFixed(1)};
    vec3 grain = textureGrad(soraRockMap, at, atX, atY).rgb / ${MEAN};
    vec2 slope = textureGrad(soraRockNormal, at, atX, atY).xy * 2. - 1.;
    // Metres to the block's nearest edge, exact at any angle: the rate its own coordinates change over the face.
    vec3 r1 = cross(dy, dgN), r2 = cross(dgN, dx);
    float area = dot(dx, r1);
    area = abs(area) < 1e-9 ? 1e-9 : area;
    vec3 gu = (dFdx(dgTile.x) * r1 + dFdy(dgTile.x) * r2) / area, gv = (dFdx(dgTile.y) * r1 + dFdy(dgTile.y) * r2) / area;
    vec2 rim = min(dgTile, 1. - dgTile) / max(vec2(length(gu), length(gv)), vec2(1e-4));
    float chip = .014 * (dgNoise((dgWorld.xz + dgWorld.y * vec2(.83, -.87)) * 19.) - .35);
    float gap = max(.011, .8 * texel), seen = clamp(.03 / max(texel, .03), 0., 1.);
    vec2 arris = (1. - smoothstep(vec2(gap), vec2(gap + .024), rim + chip)) * seen;
    vec3 outward = -normalize(gu + 1e-6) * sign(.5 - dgTile.x) * arris.x - normalize(gv + 1e-6) * sign(.5 - dgTile.y) * arris.y;
    // Rain draws dirt down from the coping in runs. The foot of a face stays damp longest.
    float along = dot(dgWorld, right), broad = dgNoise(vec2(along * .37, dgWorld.y * .5) + 7.), run = dgNoise(vec2(along * 2.9, dgWorld.y * .31) + 23.);
    float stain = smoothstep(.42, .8, .55 * broad + .45 * run);
    float grey = dot(vColor.rgb, vec3(.2126, .7152, .0722));
    vec3 pigment = mix(vec3(grey), vColor.rgb, .42);
    dgSoak = dgRain * (.55 + .45 * stain);
    diffuseColor.rgb = pigment * mix(vec3(1.), grain, .88) * (.84 + .3 * (stone - .5)) * (1. - .3 * stain)
      * (1. - .58 * max(arris.x, arris.y)) * (1. - .42 * dgSoak);
    dgRelief = normalize(dgN + (right * slope.x + up * slope.y) * .85 + outward * .5);
  }`);
    swap('fragmentShader', '#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(.9, .44, dgSoak);`);
    swap('fragmentShader', '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize((viewMatrix * vec4(dgRelief, 0.)).xyz);`);
  };
  material.customProgramCacheKey = () => `${base()}:dressed-granite-1`;
}

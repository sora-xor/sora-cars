import * as THREE from 'three';
import { photoCourse } from './photo-course';

/**
 * Weathered timber. The joinery of these streets was coloured in the red-browns of fresh varnish, and under tungsten
 * lamps that read as polished mahogany. Sugi and hinoki out in the rain for decades lose the lignin that gives them
 * their red: the stain goes to grey-brown, silver where the sun and rain reach it and nearly black where soot, hands
 * and eaves protect it. This works on the albedo before any light touches it, so the lamps keep their own colour.
 *
 * The mask is the hue of stained wood in linear light (red over green 1.3 to 6, green at least blue, dark). Vermilion
 * lacquer (red over green 9 and up), painted signs, brass and cloth fall outside and keep their pigment.
 */

export const AGED_TIMBER_GLSL = /* glsl */ `
uniform float soraTimberAge;
vec3 soraAgedTimber(vec3 albedo, vec3 world, float up) {
  float rg = albedo.r / max(albedo.g, 1e-4), gb = albedo.g / max(albedo.b, 1e-4);
  float peak = max(albedo.r, max(albedo.g, albedo.b));
  float mask = smoothstep(1.16, 1.42, rg) * (1. - smoothstep(6.2, 8.6, rg))
    * smoothstep(.86, 1.12, gb) * (1. - smoothstep(.42, .7, peak)) * soraTimberAge;
  if (mask <= .001) return albedo;
  // Broad fields a bay or two wide: neighbours were stained in different years.
  vec3 q = world * vec3(.61, .93, .57);
  float field = .5 + .5 * sin(q.x + 2.1 * sin(.37 * q.z + .8 * q.y)) * sin(q.z * 1.13 + 1.7 * sin(.41 * q.x));
  float sunny = clamp(.46 + .42 * up + .34 * (field - .5), 0., 1.);
  // The scans' boards run from fresh-sawn white to pitch black side by side. Forty winters even them out: draw each
  // toward the tone of weathered cedar, keeping the order and the grain.
  float light = .082 * pow(max(dot(albedo, vec3(.2126, .7152, .0722)), 1e-4) / .082, .7);
  vec3 oiled = light * vec3(1.42, .93, .58), silver = light * vec3(1.13, .985, .79) + .012;
  return mix(albedo, mix(oiled, silver, sunny), mask * (.84 + .13 * sunny));
}`;

/** Chains the weathering onto a material after its own edits: the last word on the albedo before the lights. */
export function ageTimber(material: THREE.Material): void {
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  const base = previousKey === THREE.Material.prototype.customProgramCacheKey ? () => previous.toString() : () => previousKey.call(material);
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(material, shader, renderer);
    const at = '#include <lights_physical_fragment>';
    if (!shader.fragmentShader.includes(at)) throw new Error('Unsupported material shader layout for aged timber');
    shader.uniforms.soraTimberAge = photoCourse;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', AGED_TIMBER_GLSL + '\nvoid main() {')
      .replace(at, /* glsl */ `{
        vec3 agedWorld = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz;
        float agedUp = (vec4(normal, 0.) * viewMatrix).y;
        diffuseColor.rgb = soraAgedTimber(diffuseColor.rgb, agedWorld, agedUp);
      }
      ${at}`);
  };
  material.customProgramCacheKey = () => `${base()}:aged-timber-2`;
}

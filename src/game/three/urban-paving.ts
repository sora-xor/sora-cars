import * as THREE from 'three';
import { PAVING_JOINTS_GLSL, sharePavingUniforms } from './paving-joints';
import { scannedSurface } from './surfaces';
import { isRealPicture } from './graphics';
import type { PeriodDistrict } from './period-city/layout';

/** The frontage's paving flags (m): the period's 45 cm concrete flags. */
const SLAB = 0.45;

/** Paved aprons behind the kerb. Keep the banks, parks and temple
 * precincts on their own ground even when a shop faces them. */
const PAVED = new Set<PeriodDistrict>(['town', 'office', 'government', 'kanda', 'residential', 'nikko',
  'onsen', 'harbour', 'quay', 'freight-yard']);
export function pavedFrontage(district: PeriodDistrict): boolean { return PAVED.has(district); }

function pavingScan() {
  const scan = scannedSurface('concrete_pavement_03');
  return { map: scan.map, normalMap: scan.normalMap, surface: scan.roughnessMap };
}

/** Scanned concrete frontage gives way to the original soil behind buildings.
 * Requires a roadDistance attribute and world XZ / soilRepeat UVs.
 * The original native pavement footprint and all ground vertices are untouched.
 */
export function createUrbanPavingMaterial(soilRepeat = 3.15): THREE.MeshStandardMaterial {
  const soil = scannedSurface('forest_ground_04'), paving = pavingScan();
  // Packed AO is applied explicitly below, after blending both scan channels.
  // Keeping the normal AO include intact lets later decorators (including the
  // vehicle visibility pass) compose without losing their insertion point.
  const material = new THREE.MeshStandardMaterial({ map: soil.map, normalMap: soil.normalMap,
    roughnessMap: soil.roughnessMap, color: '#ffffff', roughness: 1, metalness: 0,
    normalScale: new THREE.Vector2(1, 1) });
  material.name = 'SORA concrete frontage and rear soil';
  material.userData.urbanPavingTextures = [soil.map, soil.normalMap, soil.roughnessMap,
    paving.map, paving.normalMap, paving.surface];
  material.userData.urbanPaving = { fullDistance: 15, soilDistance: 22, pavingRepeat: 2.1, soilRepeat };
  // The real picture samples each scan only where it shows (perf: the frontage is all concrete, the lots behind all
  // soil; both only in the 7 m blend), with explicit gradients so the branches are safe; the same values as the mix.
  const real = isRealPicture();
  material.customProgramCacheKey = () => real ? 'sora-urban-frontage-paving-v3-real' : 'sora-urban-frontage-paving-v2';
  material.onBeforeCompile = shader => {
    sharePavingUniforms(shader);
    shader.uniforms.soraUrbanPavingColor = { value: paving.map };
    shader.uniforms.soraUrbanPavingNormal = { value: paving.normalMap };
    shader.uniforms.soraUrbanPavingSurface = { value: paving.surface };
    shader.uniforms.soraUrbanSoilTint = { value: new THREE.Color('#a9a2a6') };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float roadDistance;\nvarying float soraUrbanRoadDistance;\nvarying vec2 soraUrbanWorld;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nsoraUrbanRoadDistance = roadDistance;\nsoraUrbanWorld = (modelMatrix * vec4(position, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying float soraUrbanRoadDistance;
varying vec2 soraUrbanWorld;
${PAVING_JOINTS_GLSL}
uniform sampler2D soraUrbanPavingColor;
uniform sampler2D soraUrbanPavingNormal;
uniform sampler2D soraUrbanPavingSurface;
uniform vec3 soraUrbanSoilTint;`)
      .replace('#include <map_fragment>', `
// Both surfaces use continuous world-aligned UVs. A 1.5 ratio gives the
// concrete its measured 2.1 m repeat while soil retains its 3.15 m repeat.
float soraUrbanPavingWeight = 1.0 - smoothstep(15.0, 22.0, soraUrbanRoadDistance);
vec2 soraUrbanPavingUv = ${real ? 'soraUrbanWorld / 2.1' : 'vMapUv * 1.5'};
vec4 soraUrbanSurface = mix(texture2D(roughnessMap, vRoughnessMapUv),
  texture2D(soraUrbanPavingSurface, soraUrbanPavingUv), soraUrbanPavingWeight);
${THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )',
  'mix(texture2D(map, vMapUv) * vec4(soraUrbanSoilTint, 1.0), texture2D(soraUrbanPavingColor, soraUrbanPavingUv), soraUrbanPavingWeight)')}
// Paving slabs (finish pass, November 11): the concrete frontage as ${SLAB.toFixed(2)} m flags with dark joints and a tone
// of their own each, as the repaints draw every pavement; the scan alone resolved to one flat tone at the art grid.
vec2 soraSlab = soraUrbanWorld / ${SLAB.toFixed(3)}, soraSlabStep = fwidth(soraSlab);
// A joint line strobes by the travel across it: the lines at whole x by the travel's x, and so on.
vec2 soraSlabTravel = vec2(soraTravelKeep(soraPavingTravel.x / ${SLAB.toFixed(3)}), soraTravelKeep(soraPavingTravel.y / ${SLAB.toFixed(3)}));
float soraSlabDetail = soraSlabKeep(soraSlabStep.x) * soraSlabKeep(soraSlabStep.y) * min(soraSlabTravel.x, soraSlabTravel.y);
float soraSlabJoint = max(soraJoint(soraSlab.x, soraSlabStep.x, .04) * soraSlabTravel.x, soraJoint(soraSlab.y, soraSlabStep.y, .04) * soraSlabTravel.y);
diffuseColor.rgb *= mix(1., (1. + .07 * (soraPavingHash(floor(soraSlab)) * 2. - 1.) * soraSlabDetail) * (1. - .4 * soraSlabJoint), soraUrbanPavingWeight * soraPavingStrength);`)
      .replace('#include <roughnessmap_fragment>', THREE.ShaderChunk.roughnessmap_fragment
        .replace('texture2D( roughnessMap, vRoughnessMapUv )', 'soraUrbanSurface'))
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps
        .replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', `
vec3 soraUrbanSoilNormal = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
vec3 soraUrbanConcreteNormal = texture2D(soraUrbanPavingNormal, soraUrbanPavingUv).xyz * 2.0 - 1.0;
soraUrbanSoilNormal.xy *= 0.7;
soraUrbanConcreteNormal.xy *= 0.45;
vec3 mapN = normalize(mix(soraUrbanSoilNormal, soraUrbanConcreteNormal, soraUrbanPavingWeight));`))
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
float soraUrbanOcclusion = (soraUrbanSurface.r - 1.0) * mix(1.0, 0.8, soraUrbanPavingWeight) + 1.0;
reflectedLight.indirectDiffuse *= soraUrbanOcclusion;
#if defined(USE_CLEARCOAT)
  clearcoatSpecularIndirect *= soraUrbanOcclusion;
#endif
#if defined(USE_SHEEN)
  sheenSpecularIndirect *= soraUrbanOcclusion;
#endif
#if defined(USE_ENVMAP) && defined(STANDARD)
  float soraUrbanDotNV = saturate(dot(geometryNormal, geometryViewDir));
  reflectedLight.indirectSpecular *= computeSpecularOcclusion(soraUrbanDotNV, soraUrbanOcclusion, material.roughness);
#endif`);
    if (real) shader.fragmentShader = realPavingFetches(shader.fragmentShader);
  };
  return material;
}

/** Fetch only the scan a fragment shows (real picture): explicit gradients taken before the branches. */
function realPavingFetches(fragment: string): string {
  const swaps: [string, string][] = [
    ['vec4 soraUrbanSurface = mix(texture2D(roughnessMap, vRoughnessMapUv),\n  texture2D(soraUrbanPavingSurface, soraUrbanPavingUv), soraUrbanPavingWeight);', `
vec2 soraUrbanSoilDx = dFdx(vMapUv), soraUrbanSoilDy = dFdy(vMapUv);
vec2 soraUrbanPaveDx = dFdx(soraUrbanPavingUv), soraUrbanPaveDy = dFdy(soraUrbanPavingUv);
vec2 soraUrbanRoughDx = dFdx(vRoughnessMapUv), soraUrbanRoughDy = dFdy(vRoughnessMapUv);
vec4 soraUrbanSurface = soraUrbanPavingWeight >= 1.0 ? textureGrad(soraUrbanPavingSurface, soraUrbanPavingUv, soraUrbanPaveDx, soraUrbanPaveDy)
  : soraUrbanPavingWeight <= 0.0 ? textureGrad(roughnessMap, vRoughnessMapUv, soraUrbanRoughDx, soraUrbanRoughDy)
  : mix(textureGrad(roughnessMap, vRoughnessMapUv, soraUrbanRoughDx, soraUrbanRoughDy),
    textureGrad(soraUrbanPavingSurface, soraUrbanPavingUv, soraUrbanPaveDx, soraUrbanPaveDy), soraUrbanPavingWeight);`],
    ['mix(texture2D(map, vMapUv) * vec4(soraUrbanSoilTint, 1.0), texture2D(soraUrbanPavingColor, soraUrbanPavingUv), soraUrbanPavingWeight)',
      `(soraUrbanPavingWeight >= 1.0 ? textureGrad(soraUrbanPavingColor, soraUrbanPavingUv, soraUrbanPaveDx, soraUrbanPaveDy)
  : soraUrbanPavingWeight <= 0.0 ? textureGrad(map, vMapUv, soraUrbanSoilDx, soraUrbanSoilDy) * vec4(soraUrbanSoilTint, 1.0)
  : mix(textureGrad(map, vMapUv, soraUrbanSoilDx, soraUrbanSoilDy) * vec4(soraUrbanSoilTint, 1.0),
    textureGrad(soraUrbanPavingColor, soraUrbanPavingUv, soraUrbanPaveDx, soraUrbanPaveDy), soraUrbanPavingWeight))`],
    [`vec3 soraUrbanSoilNormal = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
vec3 soraUrbanConcreteNormal = texture2D(soraUrbanPavingNormal, soraUrbanPavingUv).xyz * 2.0 - 1.0;`,
    `vec2 soraUrbanNormalDx = dFdx(vNormalMapUv), soraUrbanNormalDy = dFdy(vNormalMapUv);
vec3 soraUrbanSoilNormal = soraUrbanPavingWeight >= 1.0 ? vec3(0.0, 0.0, 1.0)
  : textureGrad(normalMap, vNormalMapUv, soraUrbanNormalDx, soraUrbanNormalDy).xyz * 2.0 - 1.0;
vec3 soraUrbanConcreteNormal = soraUrbanPavingWeight <= 0.0 ? vec3(0.0, 0.0, 1.0)
  : textureGrad(soraUrbanPavingNormal, soraUrbanPavingUv, soraUrbanPaveDx, soraUrbanPaveDy).xyz * 2.0 - 1.0;`],
  ];
  for (const [from, to] of swaps) {
    if (!fragment.includes(from)) throw new Error('Unsupported urban paving layout for the real picture');
    fragment = fragment.replace(from, to);
  }
  return fragment;
}

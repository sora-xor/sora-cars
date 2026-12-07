import * as THREE from 'three';
import { ROAD_RELIEF_GLSL } from './road-relief';

export interface RoadFinish {
  /** Weather saturation, from scattered residual dampness (0) to wet pavement (1). */
  setWetness(value: number): void;
  /** Allows comparing the original scanned asphalt with the physical finish. */
  setEnabled(enabled: boolean): void;
  /** Metre-scaled road relief, added to the scanned normal; 0 disables it, 1 is the authored strength. */
  setRelief(strength: number): void;
  /**
   * Soft ceiling (linear radiance, before exposure) on the directional key
   * light's specular on the road; 0 or less removes it. Lamp and shop
   * (spot) highlights are never limited.
   */
  setKeySpecularLimit(value: number): void;
  /**
   * The same soft ceiling on the spot lights' specular (street-lamp pools,
   * shop lights, headlights); 0 or less removes it (the default). The
   * pixel-art finish sets it (refine round 2): the road's smooth spot
   * highlights read as airbrushed blobs there, and the renderer draws lamp
   * reflections itself (dashed columns and flecks).
   */
  setSpotSpecularLimit(value: number): void;
  /**
   * Share (0-1) of the environment's reflection taken off the road (refine
   * round 4): on a soaked night road the dusk HDR's lavender mirrored over
   * the whole carriageway, where the rain-night target keeps it navy under
   * the lamps' and signs' own reflections. 0 (the default) keeps it all.
   */
  setEnvironmentDim(value: number): void;
  /**
   * Refine round 4: the share of direct light (lamp pools, shop light, headlights) a soaked road loses at night, 0-1.
   * Wet asphalt at night shows the lamps mostly as reflections; lit as diffuse pools, the road read as an orange wash
   * where every cutscene-style repaint paints it dark navy under gold streaks.
   */
  setPoolDim(value: number): void;
  /**
   * Refine round 4: the share of ambient light (hemisphere fill, environment) a damp road loses at dusk, 0-1. A wet
   * road under an evening sky mirrors it rather than glowing with it: lit by the sky as grey asphalt, the damp dusk
   * road read grey where the dusk repaints keep it dark navy under the lamps' and windows' streaks.
   */
  setAmbientDim(value: number): void;
}

const decorated = new WeakMap<THREE.MeshStandardMaterial, RoadFinish>();
/** A road finish's ceiling uniforms, shared with its neighbours (shareSpecularLimits). */
type CeilingUniforms = { enabled: { value: number }; keySpecular: { value: number }; spotSpecular: { value: number };
  environmentDim: { value: number }; poolDim: { value: number }; ambientDim: { value: number } };
const ceilings = new WeakMap<RoadFinish, CeilingUniforms>();
/**
 * Per neighbour material, the road ceilings it follows. A module-level material (the period city's water, one per
 * picture family) is shared again by every new world, with that world's road: each renderer compiles the material anew
 * and binds the ceilings it follows then (round 26 review 2 #2: it stayed bound to the first world's road, whose
 * uniforms nothing updates once that world is gone, so a later world's moat kept that world's last mood).
 */
const limited = new WeakMap<THREE.Material, { uniforms: CeilingUniforms }>();

const fragmentParameters = /* glsl */ `
  varying vec3 soraRoadFinishWorldPosition;
  uniform float soraRoadWetness;
  uniform float soraRoadFinishEnabled;
  uniform float soraRoadReliefStrength;

  ${ROAD_RELIEF_GLSL}

  float soraRoadFinishHash(vec2 p) {
    vec3 h = fract(vec3(p.xyx) * 0.1031);
    h += dot(h, h.yzx + 33.33);
    return fract((h.x + h.y) * h.z);
  }

  float soraRoadFinishNoise(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    vec2 blend = f * f * (3.0 - 2.0 * f);
    return mix(mix(soraRoadFinishHash(cell), soraRoadFinishHash(cell + vec2(1.0, 0.0)), blend.x),
      mix(soraRoadFinishHash(cell + vec2(0.0, 1.0)), soraRoadFinishHash(cell + vec2(1.0)), blend.x), blend.y);
  }
`;

// After the physical BRDF: route the key (the only directional light) through
// a soft specular ceiling. A low sun on damp, glossy patches otherwise makes
// one blown glare disc (sunrise-wide keeps its road dark, #372c38). Lamp and
// shop spots keep their full amber streaks unless setSpotSpecularLimit gives
// them a ceiling too (the pixel-art finish, which draws its own reflections).
const keySpecularLimit = /* glsl */ `
  uniform float soraRoadKeySpecular;
  uniform float soraRoadSpotSpecular;
  bool soraRoadKeyLight = false;
  #if NUM_DIR_LIGHTS > 0
  void soraRoadKeyLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
    getDirectionalLightInfo( directionalLight, light );
    soraRoadKeyLight = true;
  }
  #define getDirectionalLightInfo soraRoadKeyLightInfo
  #endif
  void soraRoadDirect( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal,
      const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material,
      inout ReflectedLight reflectedLight ) {
    vec3 before = reflectedLight.directSpecular;
    RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    float soraRoadLimit = soraRoadKeyLight ? soraRoadKeySpecular : soraRoadSpotSpecular;
    if ( soraRoadLimit > 0.0 && soraRoadFinishEnabled > 0.5 ) {
      vec3 added = reflectedLight.directSpecular - before;
      float peak = max( added.r, max( added.g, added.b ) );
      float knee = 0.5 * soraRoadLimit;
      // Linear below the knee, then an exponential shoulder toward the ceiling.
      float limited = peak <= knee ? peak : knee + knee * ( 1.0 - exp( -( peak - knee ) / knee ) );
      reflectedLight.directSpecular = before + added * ( peak > 0.0 ? limited / peak : 0.0 );
    }
    soraRoadKeyLight = false;
  }
  #undef RE_Direct
  #define RE_Direct soraRoadDirect
  #if NUM_RECT_AREA_LIGHTS > 0
  // The shop tubes' area-light highlights on the road take the spot ceiling
  // too: a smooth LTC lobe read as an airbrushed blob in the pixel-art finish.
  void soraRoadRectArea( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal,
      const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material,
      inout ReflectedLight reflectedLight ) {
    vec3 before = reflectedLight.directSpecular;
    RE_Direct_RectArea_Physical( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    if ( soraRoadSpotSpecular > 0.0 && soraRoadFinishEnabled > 0.5 ) {
      vec3 added = reflectedLight.directSpecular - before;
      float peak = max( added.r, max( added.g, added.b ) );
      float knee = 0.5 * soraRoadSpotSpecular;
      float limited = peak <= knee ? peak : knee + knee * ( 1.0 - exp( -( peak - knee ) / knee ) );
      reflectedLight.directSpecular = before + added * ( peak > 0.0 ? limited / peak : 0.0 );
    }
  }
  #undef RE_Direct_RectArea
  #define RE_Direct_RectArea soraRoadRectArea
  #endif
`;

/** Patchy dielectric response on the actual road surface. Existing scanned
 * albedo, normal and packed ARM maps remain the source of fine detail; metre
 * scale damp areas change their BRDF response to real lamps and the environment.
 * Keep the material's base roughness near .88 in both weather states and vary
 * setWetness instead of making the entire rainy road uniformly glossy.
 */
export function decorateRoadFinish(material: THREE.MeshStandardMaterial): RoadFinish {
  const existing = decorated.get(material); if (existing) return existing;
  const wetness = { value: 0 }, enabled = { value: 1 }, keySpecular = { value: 0 }, spotSpecular = { value: 0 }, environmentDim = { value: 0 };
  const poolDim = { value: 0 }, ambientDim = { value: 0 }, relief = { value: 1 };
  const previousCompile = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  // Three's default key reads this.onBeforeCompile. Capture that original hook
  // while continuing to evaluate authored dynamic cache keys at call time.
  const baseKey = previousKey === THREE.Material.prototype.customProgramCacheKey
    ? () => previousCompile.toString() : () => previousKey.call(material);

  material.onBeforeCompile = function (shader, renderer) {
    previousCompile.call(this, shader, renderer);
    if (!shader.vertexShader.includes('#include <project_vertex>')
      || !shader.fragmentShader.includes('#include <roughnessmap_fragment>')
      || !shader.fragmentShader.includes('#include <metalnessmap_fragment>')
      || !shader.fragmentShader.includes('#include <normal_fragment_maps>')
      || !shader.fragmentShader.includes('#include <opaque_fragment>')
      || !shader.fragmentShader.includes('#include <lights_physical_pars_fragment>')) {
      throw new Error('Unsupported road material shader layout');
    }
    shader.uniforms.soraRoadWetness = wetness;
    shader.uniforms.soraRoadFinishEnabled = enabled;
    shader.uniforms.soraRoadReliefStrength = relief;
    shader.uniforms.soraRoadKeySpecular = keySpecular;
    shader.uniforms.soraRoadSpotSpecular = spotSpecular;
    shader.uniforms.soraRoadEnvironmentDim = environmentDim; shader.uniforms.soraRoadPoolDim = poolDim;
    shader.uniforms.soraRoadAmbientDim = ambientDim;
    shader.vertexShader = 'varying vec3 soraRoadFinishWorldPosition;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', /* glsl */ `
      #include <project_vertex>
      vec4 soraRoadFinishPosition = vec4(transformed, 1.0);
      #ifdef USE_BATCHING
        soraRoadFinishPosition = batchingMatrix * soraRoadFinishPosition;
      #endif
      #ifdef USE_INSTANCING
        soraRoadFinishPosition = instanceMatrix * soraRoadFinishPosition;
      #endif
      soraRoadFinishWorldPosition = (modelMatrix * soraRoadFinishPosition).xyz;
    `);
    shader.fragmentShader = fragmentParameters + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */ `
      #include <normal_fragment_maps>
      // Keep the scanned tangent-space normal, then add the same physical relief
      // that the pixel pass uses to bend road reflections. Larger footprints
      // smoothly lose unresolved aggregate instead of inventing screen noise.
      vec3 soraRoadShadingNormal = inverseTransformDirection(normal, viewMatrix);
      float soraRoadFootprint = max(length(dFdx(soraRoadFinishWorldPosition)), length(dFdy(soraRoadFinishWorldPosition)));
      soraRoadShadingNormal = soraRoadReliefNormal(soraRoadFinishWorldPosition, soraRoadShadingNormal,
        soraRoadFootprint, soraRoadReliefStrength * soraRoadFinishEnabled);
      normal = normalize(mat3(viewMatrix) * soraRoadShadingNormal);
    `);
    // Opaque scene-target metadata: asphalt .875, water .5, other surfaces 1.
    // This never turns blending on and remains present in relief-off comparisons.
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
      '#include <opaque_fragment>\ngl_FragColor.a = .875;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', /* glsl */ `
      #include <roughnessmap_fragment>
      // Fixed world coordinates keep each patch attached to the graded road
      // across chunk boundaries, camera changes and moving native car poses.
      vec2 soraRoadPatchPosition = soraRoadFinishWorldPosition.xz;
      float soraRoadBasin = 0.64 * soraRoadFinishNoise(soraRoadPatchPosition * 0.23)
        + 0.26 * soraRoadFinishNoise(soraRoadPatchPosition * 0.73 + vec2(17.1, -9.4))
        + 0.10 * soraRoadFinishNoise(soraRoadPatchPosition * 1.91 + vec2(-6.3, 21.7));
      float soraRoadPatch = smoothstep(mix(0.69, 0.41, soraRoadWetness),
        mix(0.82, 0.61, soraRoadWetness), soraRoadBasin) * soraRoadFinishEnabled;
      // A drying road (sunrise, wetness 0.2) keeps no glossy patches: they
      // mirrored the pale lavender sky as a smear beside the cars, where
      // sunrise-wide's asphalt is dry and dark.
      soraRoadPatch *= smoothstep(0.2, 0.35, soraRoadWetness);

      float soraRoadScanRoughness = 1.0;
      #ifdef USE_ROUGHNESSMAP
        soraRoadScanRoughness = texelRoughness.g;
      #endif
      // Coarse aggregate interrupts the film. Its photographed ARM pattern,
      // not animated screen noise, breaks up the reflected lamp highlights.
      soraRoadPatch *= 1.0 - 0.30 * smoothstep(0.76, 0.98, soraRoadScanRoughness);
      float soraRoadDryRoughness = clamp(roughnessFactor, 0.55, 0.98);
      float soraRoadDampRoughness = mix(0.105, 0.28, soraRoadScanRoughness);
      roughnessFactor = mix(roughnessFactor,
        mix(soraRoadDryRoughness, soraRoadDampRoughness, soraRoadPatch), soraRoadFinishEnabled);
      // Wet aggregate loses diffuse brightness while its dielectric specular
      // reflection becomes more coherent. No light color is painted into it.
      // A soaked road darkens all over, not only in its patches (refine round
      // 4, the user's rain-night target: a navy road under bright reflections).
      diffuseColor.rgb *= (1.0 - 0.28 * soraRoadPatch) * (1.0 - 0.5 * smoothstep(0.55, 0.9, soraRoadWetness) * soraRoadFinishEnabled);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', /* glsl */ `
      #include <metalnessmap_fragment>
      metalnessFactor = 0.0;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',
      `#include <lights_physical_pars_fragment>\n${keySpecularLimit}`);
    shader.fragmentShader = 'uniform float soraRoadEnvironmentDim; uniform float soraRoadPoolDim; uniform float soraRoadAmbientDim;\n'
      + shader.fragmentShader.replace('#include <lights_fragment_end>',
      '#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= 1.0 - soraRoadEnvironmentDim * soraRoadFinishEnabled;'
      + '\nreflectedLight.directDiffuse *= 1.0 - soraRoadPoolDim * soraRoadFinishEnabled;'
      + '\nreflectedLight.indirectDiffuse *= 1.0 - soraRoadAmbientDim * soraRoadFinishEnabled;');
  };
  material.customProgramCacheKey = () => `${baseKey()}:sora-road-finish-v6`;
  material.metalness = 0;
  material.needsUpdate = true;
  const controller: RoadFinish = {
    setWetness(value) { wetness.value = Number.isFinite(value) ? THREE.MathUtils.clamp(value, 0, 1) : 0; },
    setEnabled(value) { enabled.value = value ? 1 : 0; },
    setRelief(value) { relief.value = Number.isFinite(value) ? THREE.MathUtils.clamp(value, 0, 4) : 0; },
    setKeySpecularLimit(value) { keySpecular.value = Number.isFinite(value) ? Math.max(0, value) : 0; },
    setSpotSpecularLimit(value) { spotSpecular.value = Number.isFinite(value) ? Math.max(0, value) : 0; },
    setEnvironmentDim(value) { environmentDim.value = Number.isFinite(value) ? THREE.MathUtils.clamp(value, 0, 1) : 0; },
    setPoolDim(value) { poolDim.value = Number.isFinite(value) ? THREE.MathUtils.clamp(value, 0, 1) : 0; },
    setAmbientDim(value) { ambientDim.value = Number.isFinite(value) ? THREE.MathUtils.clamp(value, 0, 1) : 0; },
  };
  decorated.set(material, controller);
  ceilings.set(controller, { enabled, keySpecular, spotSpecular, environmentDim, poolDim, ambientDim });
  return controller;
}

/**
 * The road finish's specular ceilings alone (no damp patches) on the road's
 * neighbours: the gutter strip, kerbs and sidewalks (R3 Nikko shoulder
 * glare). Under the low sunrise key their rough concrete scattered one smooth
 * cream glare band along the shoulder, since only the road had the ceiling;
 * now they share its uniforms, so the road's setKeySpecularLimit and
 * setSpotSpecularLimit drive them too. `wetPaving` (kerbs and pavements, not
 * water) also shares its environment, pool and ambient dims. Wraps a material
 * once; sharing it again with another road (a new world's) re-points it, for the
 * programs compiled from then on.
 */
export function shareSpecularLimits(material: THREE.MeshStandardMaterial, road: RoadFinish, wetPaving = false): void {
  const shared = ceilings.get(road);
  if (!shared || decorated.has(material)) return;
  // Shared before (by another world): follow this road from now on, without wrapping the material again. A program
  // compiled earlier (another renderer's) keeps the ceilings of its own world.
  const followed = limited.get(material);
  if (followed) { followed.uniforms = shared; return; }
  const follow = { uniforms: shared };
  limited.set(material, follow);
  const previousCompile = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  const baseKey = previousKey === THREE.Material.prototype.customProgramCacheKey
    ? () => previousCompile.toString() : () => previousKey.call(material);
  material.onBeforeCompile = function (shader, renderer) {
    previousCompile.call(this, shader, renderer);
    if (!shader.fragmentShader.includes('#include <lights_physical_pars_fragment>')) {
      throw new Error('Unsupported shoulder material shader layout');
    }
    const uniforms = follow.uniforms;
    shader.uniforms.soraRoadFinishEnabled = uniforms.enabled;
    shader.uniforms.soraRoadKeySpecular = uniforms.keySpecular;
    shader.uniforms.soraRoadSpotSpecular = uniforms.spotSpecular;
    shader.fragmentShader = 'uniform float soraRoadFinishEnabled;\n' + shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',
      `#include <lights_physical_pars_fragment>\n${keySpecularLimit}`);
    if (wetPaving) {
      // Kerbs and pavements are wet paving too (refine round 4): they share the road's dims, so under a street lamp at
      // night or a damp dusk sky they stay dark like the carriageway beside them; lit in full, the concrete pavement
      // under Iimoriyama's lamp read as a pale gold band where the repaint keeps it dark and wet.
      shader.uniforms.soraRoadEnvironmentDim = uniforms.environmentDim; shader.uniforms.soraRoadPoolDim = uniforms.poolDim;
      shader.uniforms.soraRoadAmbientDim = uniforms.ambientDim;
      shader.fragmentShader = 'uniform float soraRoadEnvironmentDim; uniform float soraRoadPoolDim; uniform float soraRoadAmbientDim;\n'
        + shader.fragmentShader.replace('#include <lights_fragment_end>',
        '#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= 1.0 - soraRoadEnvironmentDim * soraRoadFinishEnabled;'
        + '\nreflectedLight.directDiffuse *= 1.0 - soraRoadPoolDim * soraRoadFinishEnabled;'
        + '\nreflectedLight.indirectDiffuse *= 1.0 - soraRoadAmbientDim * soraRoadFinishEnabled;');
    }
  };
  material.customProgramCacheKey = () => `${baseKey()}:sora-road-ceiling-v1${wetPaving ? '-wet' : ''}`;
  material.needsUpdate = true;
}

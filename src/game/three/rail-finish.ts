import * as THREE from 'three';
import { REAL_GROUND_GLSL, shareRealGroundUniforms } from './real/road-glsl';
import { decorateRealGloss } from './real/gloss';

/**
 * The guard rail's W-beam by daylight (finish pass, round twenty-two). As dark, mostly metallic steel the beam took
 * its tone from the dim environment: a bright highlight where its upper fold mirrors the sky toward the camera
 * (Irohazaka), one flat dark bar everywhere else (Nara's sunlit rails), where the dry repaints separate a lighter upper
 * fold from the trough and the lower fold. Galvanized zinc is a lighter, half-metallic grey: by day the beam keeps the
 * steel's highlight (the same smoothness, a brighter base) and its folds take the sun and the sky by their own normals.
 *
 * - A matte finish (`#7f868c`, metalness .3, roughness .7) shaded the folds as well but lost the highlight: Umagaeshi's
 *   and the maples' pale rails turned dull grey, visibly so at race size.
 * - Paler (`#a9adb2`) the lit fold went near-white cream.
 * - The posts keep the steel: with any lighter finish their broad faces turned to pale slabs in the sun.
 * - After dark and at dusk the share is 0 and the beam is back on the posts' own material (setRailBeam).
 */
export const RAIL_STEEL = { color: '#727b80', metalness: 0.65, roughness: 0.55 } as const;
export const RAIL_DAY = { color: '#8d9399', metalness: 0.5, roughness: 0.5 } as const;

const day = new THREE.Color(RAIL_DAY.color);

/** How far the beam takes its day finish: a late-day route's golden hours or a spring dawn, whichever is further. */
export function railDayShare(golden: number, sunrise: number): number {
  const share = Math.max(Number.isFinite(golden) ? golden : 0, Number.isFinite(sunrise) ? sunrise : 0);
  return THREE.MathUtils.clamp(share, 0, 1);
}

/** Sets the beam's material between the steel (0) and the day finish (1). */
export function applyRailFinish(material: THREE.MeshStandardMaterial, share: number): void {
  const t = Number.isFinite(share) ? THREE.MathUtils.clamp(share, 0, 1) : 0;
  material.color.set(RAIL_STEEL.color).lerp(day, t);
  material.metalness = THREE.MathUtils.lerp(RAIL_STEEL.metalness, RAIL_DAY.metalness, t);
  material.roughness = THREE.MathUtils.lerp(RAIL_STEEL.roughness, RAIL_DAY.roughness, t);
}

/**
 * Puts the beam mesh on its day finish, or back on the posts' steel. With no share the beam uses the posts' own
 * material, as built: three.js orders opaque draws by material first and by depth only within one, so a second
 * material, even with the steel's exact values, changed the order the posts and the beam draw in, and with it a few
 * art cells where they meet (two at Nara Park, two to seven elsewhere with the materials created in another order;
 * counted against the shared material in one capture run). Sharing it, night and the switch's 0 are the frame as built.
 */
export function setRailBeam(rails: THREE.Mesh, steel: THREE.Material, beam: THREE.MeshStandardMaterial, share: number): void {
  const t = Number.isFinite(share) ? THREE.MathUtils.clamp(share, 0, 1) : 0;
  const material = t > 0 ? beam : steel;
  if (rails.material !== material) rails.material = material;
  if (t > 0) applyRailFinish(beam, t);
}

/**
 * The real picture's guard rail (round 26, ROAD): galvanized zinc as real metal. Spangle and white-rust patches vary
 * its roughness, road grime darkens the lower folds, and rain lays a film on the faces that look up and beads on the
 * rest, so a street lamp draws one narrow highlight along the upper fold. Writes the HDR alpha's `1 - gloss` (a rail
 * is a weak, thin reflector: at most .45). Needs the real ground uniforms (real/road-glsl.ts).
 *
 * `paint` (round 27): the shopping streets' pedestrian pipe rail (infrastructure.ts PedestrianRails), steel painted a
 * pale cream: a satin dielectric, chipped to rust here and there, grimed low down, its upward faces filmed in rain.
 */
export function decorateRealRail(material: THREE.MeshStandardMaterial, finish: 'zinc' | 'paint' = 'zinc'): void {
  const paint = finish === 'paint';
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  const baseKey = previousKey === THREE.Material.prototype.customProgramCacheKey ? () => previous.toString() : () => previousKey.call(material);
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shareRealGroundUniforms(shader);
    if (!shader.fragmentShader.includes('#include <lights_physical_fragment>') || !shader.vertexShader.includes('#include <project_vertex>'))
      throw new Error('Unsupported rail material shader layout');
    shader.vertexShader = 'varying vec3 soraRailWorld;\nvarying vec3 soraRailLocal;\n' + shader.vertexShader.replace('#include <project_vertex>', /* glsl */ `
      #include <project_vertex>
      vec4 soraRailAt = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        soraRailAt = instanceMatrix * soraRailAt;
      #endif
      soraRailWorld = (modelMatrix * soraRailAt).xyz;
      soraRailLocal = transformed;`);
    shader.fragmentShader = REAL_GROUND_GLSL + 'varying vec3 soraRailWorld;\nvarying vec3 soraRailLocal;\nfloat soraRailGloss = 0.;\n'
      + shader.fragmentShader.replace('#include <lights_physical_fragment>', /* glsl */ `
      {
        vec3 rW = soraRailWorld;
        // Spangle (cm crystals) and white-rust patches (dm) on the zinc; grime on the lower half.
        float rSpangle = soraRGNoise(rW.xz * 31. + rW.y * 17.);
        float rRust = smoothstep(.62, .9, soraRGNoise(vec2(rW.x + rW.z, rW.y * 3.) * 2.3));
        float rLow = 1. - smoothstep(-.12, .12, soraRailLocal.y);
        vec3 rGeo = normalize((vec4(nonPerturbedNormal, 0.) * viewMatrix).xyz);
        float rUp = smoothstep(.2, .7, rGeo.y);
        float rWet = soraRealWet;
        // Weathered zinc: a dark grey (reflectance about .42), the white rust paler and matte. The beam's folds that face
        // down (the troughs under each ridge) see neither the sky nor the lamps: darker still.
        float rTrough = smoothstep(.1, .6, -rGeo.y);
        ${paint ? /* glsl */ `
        // Paint: chips worn through to rust where feet and bicycles knock it (cm spots, more of them low down).
        float rChip = smoothstep(.74, .86, soraRGNoise(vec2(rW.x - rW.z, rW.y) * 23.) + .12 * rLow);
        diffuseColor.rgb = mix(vec3(.6, .59, .53) * (.94 + .08 * rSpangle), vec3(.16, .09, .055), rChip) * (1. - .22 * rLow) * (1. - .3 * rTrough);
        metalnessFactor = 0.;
        float rDry = mix(.42 + .08 * rSpangle, .82, rChip);
        float rWetRough = mix(mix(.24, .6, rChip), mix(.1, .5, rChip), rUp) + .05 * (rSpangle - .5);` : /* glsl */ `
        diffuseColor.rgb = vec3(.41, .425, .44) * (.88 + .16 * rSpangle) * mix(1., 1.3, rRust) * (1. - .25 * rLow) * (1. - .45 * rTrough);
        metalnessFactor = mix(.75, .3, rRust) * (1. - .25 * rLow);
        float rDry = mix(.3 + .1 * rSpangle, .72, rRust);
        // Wet: a film on the faces that look up, beads on the rest; both tighten the lamps' highlights, and the spangle
        // still varies them (the highlight breaks along the beam instead of one even stripe).
        float rWetRough = mix(mix(.2, .45, rRust), mix(.08, .3, rRust), rUp) + .08 * (rSpangle - .5);`}
        roughnessFactor = mix(rDry, rWetRough, smoothstep(.3, .8, rWet));
        // The faces that look up mirror like the road; the beam's faces toward the road a little (PIPELINE's reflections
        // run on them too: the street's lights slide along the rail as the car passes).
        soraRailGloss = mix(.2, .45, rUp) * (1. - roughnessFactor) * (1. - rTrough);
      }
      #include <lights_physical_fragment>`);
  };
  material.customProgramCacheKey = () => `${baseKey()}:sora-real-rail-${paint ? 'paint-' : ''}v1`;
  material.needsUpdate = true;
  decorateRealGloss(material, 'soraRailGloss');
}

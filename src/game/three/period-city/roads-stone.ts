import type { MeshStandardMaterial } from 'three';
import { REAL_ROCK_HEADER, REAL_ROCK_NORMAL, REAL_ROCK_VERTEX_HEADER, shareRealTerrainUniforms } from '../real/nature-terrain';

/** Use the same wet andesite maps as the hillside. The projection follows
 * world units even on stretched instances, so adjacent blocks share strata. */
export function weatherStone(material: MeshStandardMaterial) {
  const paint = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.name = 'Wayside / weathered andesite';
  material.customProgramCacheKey = () => key + '/stone';
  material.onBeforeCompile = (shader, renderer) => {
    paint.call(material, shader, renderer);
    shareRealTerrainUniforms(shader);
    shader.vertexShader = REAL_ROCK_VERTEX_HEADER + '\nvarying float vMineral;\n' + shader.vertexShader
      .replace('#include <project_vertex>', `
        #include <project_vertex>
        vec4 cliffPoint = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          cliffPoint = instanceMatrix * cliffPoint;
        #endif
        vNatureRockWorld = (modelMatrix * cliffPoint).xyz * 1.45;
        vNatureRockNormal = inverseTransformDirection(transformedNormal, viewMatrix);
        // The outcrop's stone and moss are matte. Leave roots, ferns and sedge alone.
        vMineral = smoothstep(.80,.86,abs(_finish.y));
      `);
    shader.fragmentShader = REAL_ROCK_HEADER + '\nvarying float vMineral;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        float natureRockAmount = natureRock * vMineral;
        if (natureRock > 0.) {
          vec3 mineral = natureRockColour();
          vec3 surface = clamp(mineral * 8.6, vec3(.14), vec3(3.3));
          diffuseColor.rgb *= mix(vec3(1.), surface, .88 * natureRockAmount);
        }
      `)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + REAL_ROCK_NORMAL);
  };
  return material;
}

import type { IUniform } from 'three';
import type { Route } from './roads-plan';
import { bakedEnamel } from './baked-model';

// Dye the shaft and caps in the same paint throughout a shopping district.
// The castings, brass stays, seals and glass keep the baked surface colour.
export const postEnamel: Record<Route | 'stations', string> = {
  tokyo: '#8a9997', kyoto: '#7d5a44', nara: '#805743', aizu: '#566f66',
  stations: '#568490', hakone: '#58595e', nikko: '#7d4a37', iroha: '#5c6154',
};

/** Twin opal globes. Centre the light behind the diffuser, keeping
 * the cast-iron frame in shade under the rolled bronze lip. */
export function globeFinish(night: IUniform<number>) {
  const material = bakedEnamel(night);
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.name = 'Suzuran / ribbed opal glass';
  material.customProgramCacheKey = () => key + ':suzuran';
  material.onBeforeCompile = function(shader, renderer) {
    compile.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', `
      vec3 globeOffset = vec3(abs(vHull.x) - .5, vHull.y - 3.74, vHull.z);
      float globeDistance = dot(globeOffset, globeOffset);
      float switched = smoothstep(.045, .38, dusk);
      float frost = dot(normal, normalize(vViewPosition));
      float flare = smoothstep(.0, .95, frost);
      // Shallow pressed flutes. Integrate their contrast with distance so
      // the horizon sees a single opalescent light through rain and fog.
      float rib = vHull.y * 425.;
      float bands = cos(rib) * (1. - smoothstep(.9, 3.1, fwidth(rib)));
      if (vFinish.z > 1.) {
        float rim = smoothstep(.12, .201, abs(globeOffset.y));
        float centre = flare / (1. + 63. * globeOffset.y * globeOffset.y);
        vec3 hue = mix(vec3(1.,.74,.48), vec3(1.,1.09,1.23), centre);
        totalEmissiveRadiance = diffuseColor.rgb * (.05 + switched * hue * vFinish.z
          * (.43 + .87 * centre) * (1. - .47 * rim) * (1. + .066 * bands));
        roughnessFactor = .24 + .036 * bands;
      } else {
        float underCap = 1. - smoothstep(.14, .237, globeOffset.y);
        float falloff = .154 / (.029 + globeDistance);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .75, .42) * switched * falloff * underCap;
      }
      #include <lights_physical_fragment>
    `);
  };
  return material;
}

import type { MeshStandardMaterial } from 'three';
import { shareRealTerrainUniforms } from '../real/nature-terrain';
import { realGroundUniforms } from '../real/road-glsl';
import { scannedSurface } from '../surfaces';

/** Dressed stone on the gate and its steps. Blend three projections across
 * the rounded shafts and bevels so the grain continues over the tread tops.
 * Keep the coordinates near zero even when the chunk is far up the valley. */
export function cutStone(material: MeshStandardMaterial) {
  material.name = 'Sannai / dressed stone';
  if (typeof document === 'undefined') return material;
  const grit = scannedSurface('asphalt_02');
  const paint = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '/ishimon';
  material.onBeforeCompile = (shader, renderer) => {
    paint.call(material, shader, renderer);
    shareRealTerrainUniforms(shader);
    shader.uniforms.stoneGrit = { value: grit.map };
    shader.uniforms.stoneRelief = { value: grit.normalMap };
    shader.uniforms.stoneWet = realGroundUniforms.soraRealWet;
    shader.vertexShader = 'varying vec3 vStone;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vStone = position;
      #ifdef USE_INSTANCING
        vStone = mat3(instanceMatrix) * vStone;
      #endif
      vStone = mat3(modelMatrix) * vStone;
    `);
    shader.fragmentShader = /* glsl */ `
      varying vec3 vStone;
      uniform sampler2D natureRockMap, stoneGrit, stoneRelief;
      uniform float stoneWet;
      // The rock scan supplies larger mineral inclusions. Read the fine
      // aggregate separately to keep the dressed surfaces relatively flat.
      vec4 stoneFace(vec2 uv) {
        // Use the central strip of the bank. The outer stones in the
        // scan carry distinct fern fronds that would repeat on the posts.
        vec3 rock = texture2D(natureRockMap, vec2(.42, .39) + uv * vec2(.077, .147)).rgb;
        float grit = texture2D(stoneGrit, uv).g;
        vec2 relief = texture2D(stoneRelief, uv).xy * 2. - 1.;
        float grain = clamp((grit - .11) * 3.4, -.19, .36);
        float mineral = clamp(.61 + 3.95 * rock.g, .66, 1.42);
        return vec4(mineral + grain, relief, rock.g - rock.b);
      }
    ` + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      vec3 n = inverseTransformDirection(normal, viewMatrix);
      vec3 blend = n * n;
      blend *= blend;
      blend /= dot(blend, vec3(1.));
      vec3 uvw = vStone * .78 + vec3(.13, .57, .36);
      vec4 sx = stoneFace(uvw.zy) * blend.x;
      vec4 sy = stoneFace(uvw.xz) * blend.y;
      vec4 sz = stoneFace(uvw.xy) * blend.z;
      float grain = sx.x + sy.x + sz.x;
      // Splash up the shafts, shelter beneath the capitals and worn
      // walking line through the middle of the stair, in local metres.
      float side = smoothstep(.55, 1.18, abs(vHull.x));
      float low = 1. - smoothstep(.18, 1.23, vHull.y);
      float underLip = smoothstep(2.63, 3.1, vHull.y);
      float stepEdge = smoothstep(.36, .59, vHull.z) * side;
      float sheltered = max(max(low * side, stepEdge), .48 * underLip);
      float growth = smoothstep(.015, .085, sx.w + sy.w + sz.w);
      float recess = 1. - smoothstep(.63, .97, grain);
      float moss = clamp((.24 + .72 * sheltered) * growth + .81 * recess * sheltered, 0., .92);
      // Water lingers on treads and the crown, draining down the uprights.
      float exposure = .44 + .56 * max(n.y, 0.);
      float wet = smoothstep(.36, .97, stoneWet) * exposure;
      vec3 stoneTint = mix(vec3(.94, 1.075, 1.), vec3(.66, .94, .32), moss);
      diffuseColor.rgb *= stoneTint * (grain + .14 * moss) * (1. - .24 * wet);
      roughnessFactor = mix(roughnessFactor, .42 + .12 * (grain - 1.), wet);
      // Project the relief onto the tangent plane. No UV seam or singular
      // tangent frame where the shaft rolls into its capital.
      vec3 slope = vec3(sy.y + sz.y, sx.z + sz.z, sx.y + sy.z);
      slope -= n * dot(n, slope);
      normal = normalize(normal + mat3(viewMatrix) * slope * (.61 - .22 * wet));
    `);
  };
  return material;
}

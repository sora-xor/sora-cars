import type { MeshStandardMaterial } from 'three';
import { natureMaterials } from '../real/nature-trees';
import { scannedSurface } from '../surfaces';
import { weatherStone } from './roads-stone';

// The long boards only have bake samples at their ends. Approximate the
// portion of the sky blocked by the two kick rails at an interior point.
// The rail flares towards the landings, as in art/shinkyo/build.py.
const bridgeWear = /* glsl */ `
  if (woodMask > .5 && abs(vFinish.y - .59) < .005) {
    float rail = 3.225 + .225 * clamp((abs(vHull.z) - 12.) / 1.76, 0., 1.);
    float gap = max(0., abs(abs(vHull.x) - rail) - .136);
    float shade = 1. - gap * inversesqrt(gap * gap + .30 * .30);
    diffuseColor.rgb *= 1. - shade * vec3(.46, .56, .58);
    roughnessFactor += .08 * shade;
  }
  // Use the river stone shader's continuous noise to break up the metal
  // finish. Weathered bronze scatters light, the gilt stays bright.
  vec2 castUV = vec2(vHull.z + .61 * vHull.x, vHull.y - .34 * vHull.x);
  float castDetail = 1. - smoothstep(.004, .025, length(fwidth(castUV)));
  if (metalnessFactor > .58 && vFinish.z > .10 && castDetail > 0.) {
    float stain = .61 * natureRockNoise(castUV * 16.) + .39 * natureRockNoise(castUV * 89.);
    float oxide = smoothstep(.34, .78, stain) * castDetail;
    if (vFinish.y > .34) {
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.094, .19, .15), oxide * .79);
      metalnessFactor *= 1. - .78 * oxide;
      roughnessFactor += .24 * oxide;
    } else {
      diffuseColor.rgb *= 1. - vec3(.24,.48,.65) * oxide;
      roughnessFactor += .17 * oxide;
    }
  }
`;

/** The lower trunk shares its bark with the live sugi. On the hall, read
 * only the relief and value of the planks through the painted finish.
 * Keep the material masks flat per face so the lanterns, metalwork, paper
 * streamers and straw never receive wood grain. */
export function sannaiWood(material: MeshStandardMaterial, name: 'tarosugi' | 'jinjaodo' | 'shinkyo') {
  const cedar = name === 'tarosugi', bridge = name === 'shinkyo';
  // Installs both the stone projection on the piers and the noise used by
  // bridgeWear. Wrap the completed stone shader to add wood grain last.
  if (bridge) weatherStone(material);
  const paint = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.name = cedar ? 'Sannai / fluted bark' : 'Sannai / lacquered timber';
  if (bridge) material.defines = { ...material.defines, SANNAI_BRIDGE: 1 };
  if (typeof document !== 'undefined') {
    const wood = cedar ? natureMaterials('conifer').bark : scannedSurface('japanese_cedar_planks');
    material.map = wood.map;
    material.normalMap = wood.normalMap;
    material.normalScale.setScalar(cedar ? 1.12 : .46);
  }
  material.customProgramCacheKey = () => key + '/' + name;
  const project = bridge
    // Fourteen planks per scan, fourteen courses per four metres. Align
    // the joints with the mesh. Turn the grain on the rail and stringer
    // caps to follow the span, along Z.
    ? `bool course = abs(_finish.y - .59) < .005 && _finish.x < .1;
       vec2 grain = course ? vec2(position.z, position.x) * .25
         : (abs(normal.y) > .78 ? vec2(position.x, position.z)
                                : vec2(position.y, position.x + position.z)) * .56;`
    : cedar
    // Four turns around the main stem. The wrap lies behind the tree.
    ? `vec2 grain = vec2(atan(position.x, -position.z) * .63661977, position.y * .58);`
    : `vec2 grain = vec2(position.x + position.z,
                         position.y + .55 * (position.x - position.z) * abs(normal.y)) * .74;`;
  const mask = cedar ? 'step(.75, vFinish.y)' : 'float(vFinish.x < .1 && vFinish.y < .7 && vFinish.z < .1)';
  const value = cedar
    ? 'clamp(dot(scan, vec3(1.92, 2.8, .73)), .21, 3.7)'
    : 'clamp(.54 + scan.r * 1.34, .56, 1.32)';
  material.onBeforeCompile = (shader, renderer) => {
    paint.call(material, shader, renderer);
    if (!material.map || !material.normalMap) return;
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      ${project}
      vMapUv = grain;
      vNormalMapUv = grain;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      float woodMask = ${mask};
      vec3 scan = texture2D(map, vMapUv).rgb;
      diffuseColor.rgb *= mix(1., ${value}, woodMask);
    `).replace('#include <normal_fragment_maps>', `
      vec3 grainNormal = texture2D(normalMap, vNormalMapUv).xyz * 2. - 1.;
      // A strand or paper edge can project to a line in bark UVs. Even
      // zero tangent weights propagate an invalid frame (NaN * 0). Keep
      // the derivative-based samples above the branch and use the mesh
      // normal for fittings and for degenerate wood projections.
      if (woodMask > .5) {
        grainNormal.xy *= normalScale;
        vec3 relief = tbn * grainNormal;
        float lengthSq = dot(relief, relief);
        if (lengthSq > 1e-8 && lengthSq < 16.)
          normal = relief * inversesqrt(lengthSq);
      }
      ${bridge ? bridgeWear : ''}
    `);
  };
  return material;
}

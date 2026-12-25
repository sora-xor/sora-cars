import * as THREE from 'three';
import { natureUniforms } from '../real/nature-trees';
import { decorateWorldGi } from '../world-gi';

// Bend from the root in both passes. The woody stems of the azalea
// are stiffer than the long silvergrass culms. Ropes and roots stay put.
function wind(shader: THREE.WebGLProgramParametersWithUniforms) {
  const { natureWet, natureTime, natureWind } = natureUniforms;
  Object.assign(shader.uniforms, { natureWet, natureTime, natureWind });
  shader.vertexShader = /* glsl */ `
    attribute vec3 _finish;
    attribute vec3 _surface;
    uniform float natureTime, natureWind;
  ` + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
    #include <begin_vertex>
    if (_finish.z > .5 && _finish.z < 3.5) {
      float h = max(0., position.y);
      float phase = 1.79 * natureTime + dot(instanceMatrix[3].xz, vec2(.48, .72));
      float gust = sin(phase) + .38 * sin(2.33 * phase + position.z * 6. + h);
      transformed.xz += natureWind * gust * h * h * vec2(.023, .009);
    }
  `);
}

// Use the incident light after the renderer tests the occluders between
// the leaf and that lamp. A vein scatters less light than a thin leaf edge.
const throughLeaf = /* glsl */ `
vec3 komichiTransmission = vec3(0.);
void komichiDirect(IncidentLight light, vec3 p, vec3 n, vec3 view, vec3 coat,
                   PhysicalMaterial tissue, inout ReflectedLight reflected) {
  RE_Direct(light, p, n, view, coat, tissue, reflected);
  float back = max(0., -dot(n, light.direction));
  float forward = max(0., -dot(view, light.direction));
  reflected.directDiffuse += light.color * BRDF_Lambert(tissue.diffuseContribution)
    * komichiTransmission * back * (.74 + .80 * forward * forward);
}
#undef RE_Direct
#define RE_Direct komichiDirect
`;

export function plantingMaterials(bark: THREE.Texture | null = null) {
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = wind;
  depth.customProgramCacheKey = () => 'komichi-wind-1';
  const surface = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true });
  surface.name = 'Komichi / leaf, fibre, bark';
  surface.onBeforeCompile = shader => {
    wind(shader);
    if (bark) {
      shader.uniforms.rootBark = { value: bark };
      shader.defines = { ...shader.defines, KOMI_BARK: '' };
    }
    const vary = 'varying vec3 vGrowth, vFinishK; varying float vKHeight;\n';
    shader.vertexShader = vary + shader.vertexShader
      .replace('#include <defaultnormal_vertex>', /* glsl */ `
        #include <defaultnormal_vertex>
        #ifdef USE_INSTANCING
          // The upper root collar shears toward a leaning stem. The
          // standard instance normal assumes perpendicular axes.
          if (_finish.z > 3.5)
            transformedNormal = normalMatrix * transpose(inverse(mat3(instanceMatrix))) * objectNormal;
        #endif
      `)
      .replace('#include <color_vertex>', /* glsl */ `
      #include <color_vertex>
      vGrowth = _surface;
      vKHeight = position.y;
      if (_finish.z > 3.5) vGrowth.z = position.y;
      vFinishK = _finish;
      // Autumn placements carry the original linear russet/gold tint.
      // Keep the veins and crown occlusion baked into the leaf samples.
      #ifdef USE_INSTANCING_COLOR
        if (instanceColor.r > 1.18 * instanceColor.g && _finish.z > .5 && _finish.z < 2.5)
          vColor.rgb = max(color.r, color.g * .92) * 2.55 * instanceColor;
        else if (_finish.z == 2.) vColor.rgb = color.rgb;
      #endif
    `);
    shader.fragmentShader = vary + 'uniform float natureWet; uniform sampler2D rootBark;\n' + shader.fragmentShader
      // Use the same fixed light-space taps as the close portrait shader.
      .replace('#include <shadowmap_pars_fragment>', THREE.ShaderChunk.shadowmap_pars_fragment
        .replaceAll('interleavedGradientNoise( gl_FragCoord.xy ) * PI2', '0.0')
        .replace('shadowRadius * texelSize.x', 'min(shadowRadius, 2.0) * texelSize.x'))
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + throughLeaf)
      .replace('#include <color_fragment>', /* glsl */ `
        #include <color_fragment>
        vec2 uvK = vGrowth.xy;
        float along = abs(uvK.x - .5);
        float vein = 1. - smoothstep(.006, .036, along);
        float ridge = 6.7 * (uvK.y - .66 * along + .31 * along * along);
        float spanK = max(fwidth(ridge), .018);
        float rib = abs(fract(ridge + .5) - .5);
        float ribs = (1. - smoothstep(.02, .054 + .5 * spanK, rib))
            * (1. - smoothstep(.06, .62, spanK)) * (1. - smoothstep(.23, .51, along));
        float fibres = uvK.x * 188. + 2.4 * sin(uvK.y * 35. + uvK.x * 17.);
        float fine = 1. - smoothstep(.055,.25,fwidth(uvK.x));
        float bark = (sin(fibres) + sin(2.17 * fibres + 1.2)) * (1. - smoothstep(.35,3.9,fwidth(fibres)));
        float leaf = 1. - step(.45,abs(vFinishK.z - 1.));
        float stalk = leaf * fine * (.39 * vein + .126 * ribs);
        diffuseColor.rgb *= 1. + stalk;
        diffuseColor.rgb *= 1. + ((vFinishK.z > 3.5 && vFinishK.z < 4.5) || vFinishK.z < .5 ? .13 * bark : 0.);
        diffuseColor.rgb *= 1. - natureWet * mix(.31,.17,leaf);
        #ifdef KOMI_BARK
          // Follow the root grain around each fork with the same bark
          // scan as the parent tree. Base bark has two wraps per trunk.
          vec2 growth = uvK * vec2(1., 1.82);
          vec2 dx = dFdx(growth), dy = dFdy(growth);
          if (vFinishK.z > 4.5) {
            // Cross the two scales of rough bark grain in the earth at
            // ground level. The local section has the same lean as the roots.
            vec3 grit = textureGrad(rootBark, growth, dx, dy).rgb;
            vec3 dust = textureGrad(rootBark, growth.yx * 2.7, dx.yx * 2.7, dy.yx * 2.7).rgb;
            diffuseColor.rgb *= .51 + 2.84 * grit + 1.67 * dust;
          } else if (vFinishK.z > 3.5) {
            vec3 ridges = textureGrad(rootBark, growth, dx, dy).rgb;
            // Damp at the soil, darkest under the flutes of the trunk.
            float joinShade = 1. - .78 * smoothstep(.056, .23, vGrowth.z);
            vec3 wood = (.095 + 3.92 * ridges) * diffuseColor.rgb * joinShade;
            diffuseColor.rgb = mix(wood, vec3(dot(wood,vec3(.213,.715,.072))), .22 + .43 * natureWet)
              * (1. - .38 * natureWet);
          }
        #endif
      `)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinishK.x;')
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        float roughnessFactor = mix(vFinishK.y, max(.22,vFinishK.y*.59), natureWet);
      `)
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        if (vFinishK.z > .5 && vFinishK.z < 2.5) {
          float openSky = clamp(vGrowth.z, 0., 1.);
          float seed = (1. - leaf) * step(.695,vFinishK.y) * smoothstep(.62,.85,vKHeight);
          vec3 tintK = mix(vec3(1.18,1.,.92), vec3(1.28,1.14,.61), leaf);
          komichiTransmission = tintK * (.49 - .16 * leaf + .27 * seed) * (1. - 1.25 * stalk);
          totalEmissiveRadiance += diffuseColor.rgb * tintK * (.041 + (.152 + .142*seed) * openSky);
        }
      `);
  };
  surface.customProgramCacheKey = () => bark ? 'komichi-leaf-4-bark' : 'komichi-leaf-4';
  decorateWorldGi(surface, { fill: 1.3, shops: .53, lamps: .95, wrap: .29, floor: .016, key: 'komichi' });
  return { surface, depth };
}

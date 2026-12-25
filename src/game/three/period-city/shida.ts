import * as THREE from 'three';
import { natureUniforms } from '../real/nature-trees';
import { scannedSurface } from '../surfaces';
import { decorateWorldGi } from '../world-gi';

// Local Y = 0 at soil level. Lower, older leaves respond less to the wind.
// Sample the gust at the crown so leaflets and stems cannot pull apart.
function bend(shader: THREE.WebGLProgramParametersWithUniforms) {
  const { natureTime, natureWind } = natureUniforms;
  Object.assign(shader.uniforms, { natureTime, natureWind });
  shader.vertexShader = `
    uniform float natureTime, natureWind;
  ` + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    #ifdef USE_INSTANCING
      vec2 crown = (modelMatrix * instanceMatrix[3]).xz;
      float wave = dot(crown, vec2(.47,.83)) - natureTime * 1.48;
      float gust = sin(wave) + .38 * sin(1.92 * wave + .49);
      float h = max(0.,position.y);
      transformed.xz += vec2(.053,.027) * (h*h*gust*natureWind);
    #endif
  `);
}

/** Two-sided curved leaflets. The Blender export stores coordinates across
 * each pinna in _surface, shared by the half-blades at the central vein. */
export class Shida extends THREE.MeshStandardMaterial {
  readonly depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });

  constructor() {
    super({ side: THREE.DoubleSide, vertexColors: true, roughness: .65 });
    this.name = 'Sannai / fern';
    this.depth.onBeforeCompile = bend;
    this.depth.customProgramCacheKey = () => 'shida-depth';
    this.onBeforeCompile = shader => {
      bend(shader);
      shader.uniforms.natureWet = natureUniforms.natureWet;
      shader.vertexShader = `
        attribute vec3 _surface;
        varying vec3 vPinna;
      ` + shader.vertexShader.replace('#include <color_vertex>', `
        #include <color_vertex>
        vPinna = _surface;
      `);
      shader.fragmentShader = `
        varying vec3 vPinna;
        uniform float natureWet;
      ` + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float across = abs(vPinna.y);
        float width = fwidth(vPinna.y);
        float leaf = vPinna.z;
        float midrib = (1.-smoothstep(.025,.11+width,across))*(1.-smoothstep(.15,.8,width));
        float veins = (vPinna.x - .14*across)*10.;
        float ribs = (1.-smoothstep(.05,.14,abs(fract(veins)-.5))) *
          (1.-smoothstep(.12,.5,fwidth(veins)));
        diffuseColor.rgb *= 1. + leaf * (.55*midrib + .20*ribs + .17*across + .09*vPinna.x);
        diffuseColor.rgb *= 1. - .14*natureWet;
      `).replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = .62 - .21*natureWet + .044*across;
      `).replace('#include <emissivemap_fragment>', `
        // Thin blades return a little light on the sheltered side.
        totalEmissiveRadiance += diffuseColor.rgb * vec3(.095,.12,.043) * leaf;
      `);
    };
    decorateWorldGi(this, { key: 'shida', lamps: 1, shops: 0, floor: .06, fill: 1.8 });
  }

  override dispose() {
    this.depth.dispose();
    super.dispose();
  }
}

/** The soil conforms to the conical bed beneath Tarō-sugi. Its matte
 * finish distinguishes it from the curled leaves, moss and windfall. */
export function forestBed() {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: .86 });
  m.name = 'Sannai / cedar litter';
  if (typeof document !== 'undefined') {
    const soil = scannedSurface('forest_ground_04');
    m.map = soil.map;
    m.normalMap = soil.normalMap;
    m.normalScale.setScalar(.74);
  }
  m.onBeforeCompile = shader => {
    if (!m.map || !m.normalMap) return;
    shader.vertexShader = `
      attribute vec3 _finish;
      varying float vSoil;
    ` + shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vSoil = step(.95, _finish.y);
      vMapUv = vNormalMapUv = position.xz * .52;
    `);
    shader.fragmentShader = 'varying float vSoil;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 soil = texture2D(map, vMapUv).rgb;
        diffuseColor.rgb *= mix(vec3(1.), clamp(.34 + 4.2 * soil, .34, 2.15), vSoil);
      `)
      .replace('#include <normal_fragment_maps>', `
        vec3 relief = texture2D(normalMap, vNormalMapUv).xyz * 2. - 1.;
        relief.xy *= normalScale * vSoil;
        normal = normalize(tbn * relief);
      `);
  };
  decorateWorldGi(m, { key: 'root-bed', lamps: 1, shops: 0, floor: .06, fill: 1.8 });
  return m;
}

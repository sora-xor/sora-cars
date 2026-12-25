import * as THREE from 'three';
import { bakedEnamel, decodeModel } from '../period-city/baked-model';

/** The two faces of the course PA share the car's original red disc.
 * Blender's UVs face the reader on both sides, including on the return. */
export function speakerFinish(night: THREE.IUniform<number>, emblem: THREE.Texture) {
  const material = bakedEnamel(night);
  const paint = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.name = '沿道放送 / SORA opal glass';
  material.userData.warmTextures = [emblem];
  material.onBeforeCompile = (shader, renderer) => {
    paint.call(material, shader, renderer);
    shader.uniforms.paLogo = { value: emblem };
    shader.uniforms.paCrop = { value: (1 - (emblem.userData.ring ?? .3)) / .916 };
    const varying = 'varying vec3 vPA;\n';
    shader.vertexShader = varying + 'attribute vec3 _surface;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPA = _surface;');
    shader.fragmentShader = varying + 'uniform sampler2D paLogo; uniform float paCrop;\n' + shader.fragmentShader
      .replace('#include <lights_physical_fragment>', `
        vec2 disc = vPA.xy - .5;
        vec2 dx = dFdx(disc), dy = dFdy(disc);
        if (vPA.z > .5) {
          vec3 ink = textureGrad(paLogo, vec2(.5) + paCrop * disc, dx * paCrop, dy * paCrop).rgb;
          // The return shades the acrylic near the rim. A broad horizontal
          // fluorescent tube behind the diffuser fills its centre at dusk.
          // The opal face is recessed behind the lip. Keep the red dye
          // saturated when a sodium lamp sits directly above the fitting.
          float rim = smoothstep(.405, .5, length(disc));
          float dye = 1. - smoothstep(.1, .78, ink.g);
          ink *= mix(vec3(1.), vec3(.78, .35, .39), dye * dusk);
          diffuseColor.rgb *= ink * (.49 - .22 * rim) * (1. - .6 * dusk * dye);
          totalEmissiveRadiance *= ink * (1.05 - .25 * abs(disc.y) - .35 * rim);
        }
        #include <lights_physical_fragment>`);
  };
  material.customProgramCacheKey = () => key + '/hibiki';
  return material;
}

export async function loadSpeakers(url: string, night: THREE.IUniform<number>, emblem: THREE.Texture, capacity: number) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Course PA (${response.status})`);
  const model = await decodeModel(await response.arrayBuffer());
  // Undo the export offset once, keeping the lamp matrices identical.
  model.translate(0, 5, 0);
  const mesh = new THREE.InstancedMesh(model, speakerFinish(night, emblem), capacity);
  mesh.name = '沿道放送 / SORA';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.count = 0;
  return mesh;
}

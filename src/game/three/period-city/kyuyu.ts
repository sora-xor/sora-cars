import * as THREE from 'three';
import { ManagedTextureLoader } from '../asset-texture-loader';
import { bakedEnamel } from './baked-model';

export function meterPlate() {
  return new ManagedTextureLoader().loadAsync(import.meta.env.BASE_URL + 'assets/models/kyuyu/meter.webp');
}

/** The AS-61 has two faces. Both sets of counter wheels use the same digit
 * strip, in Blender UV convention, and retain their own paint under any dye. */
export function dispenserFinish(night: THREE.IUniform<number>, meter: THREE.Texture) {
  const mat = bakedEnamel(night);
  const paint = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.name = '旭光石油 / AS-61';
  meter.colorSpace = THREE.SRGBColorSpace;
  meter.anisotropy = 4;
  mat.userData.warmTextures = [meter];
  mat.addEventListener('dispose', () => meter.dispose());
  mat.onBeforeCompile = (shader, renderer) => {
    paint.call(mat, shader, renderer);
    shader.uniforms.pumpMeter = { value: meter };
    const varyings = 'varying vec3 kyPlate, dialNormal;\n';
    shader.vertexShader = varyings + 'attribute vec3 _surface;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        kyPlate = _surface;
        dialNormal = vec3(0., 0., 1.);
        #ifdef USE_INSTANCING
          dialNormal = mat3(instanceMatrix) * dialNormal;
        #endif
        dialNormal = normalize(normalMatrix * dialNormal);`);
    shader.fragmentShader = varyings + 'uniform sampler2D pumpMeter;\n' + shader.fragmentShader
      .replace('#include <lights_physical_fragment>', `
        // 4 = screenprint, 5 = opal meter, 6 = mechanical drum.
        vec2 tx = dFdx(kyPlate.xy), ty = dFdy(kyPlate.xy);
        if (kyPlate.z > 3.5) {
          vec3 ink = textureGrad(pumpMeter, kyPlate.xy, tx, ty).rgb;
          diffuseColor.rgb *= ink;
          totalEmissiveRadiance *= ink;
          if (kyPlate.z > 4.5) {
            // Carry the reflection across the whole window, including the
            // raised rollers. No extra transparent pass over the register.
            vec3 eye = normalize(vViewPosition);
            float fresnel = pow(max(0., 1. - abs(dot(dialNormal, eye))), 4.);
            float line = abs(dot(eye, viewMatrix[1].xyz) + .18 - .12 * vHull.x);
            float strip = 1. - smoothstep(.012, .065, line);
            totalEmissiveRadiance += vec3(.86,.94,1.) *
              (.009 + .032 * fresnel + strip * mix(.018, .052, dusk));
          }
        }
        #include <lights_physical_fragment>`);
  };
  mat.customProgramCacheKey = () => key + '/kyuyu-v1';
  return mat;
}

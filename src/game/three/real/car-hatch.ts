import { carPartBytes } from './car-part-bytes';
import type * as THREE from 'three';
import type { CarBuild } from '../../car-builds';
import { decodeModel } from '../period-city/baked-model';
import { FITTING_ALPHA } from './car-fittings';
import { enamelLight } from './car-enamel';

// The two pieces leave the car independently. Each replaces one procedural
// draw, shares its buffers across the fleet and can fall back on its own.
function trimLoader(path: string, fallback: string) {
  let shared: Promise<THREE.BufferGeometry | undefined> | undefined;
  async function request(base: string) {
    return decodeModel(await carPartBytes(base, path));
  }
  return (base: string) => shared ??= request(base).catch(error => {
    shared = undefined;
    console.warn(fallback, error);
    return undefined;
  });
}

export const loadHatch = trimLoader('showa/hatch.glb', 'Keeping the stock hatch edge.');
const loadValance = trimLoader('senroku/valance.glb', 'Keeping the stock exhaust sleeve.');
export const loadShelf = trimLoader('stereo/shelf.glb', 'Keeping the factory parcel shelf.');

// One draw behind the rear screen. Only the flutes and lens carry an
// emission channel. Each car owns its brake signal while sharing the mesh.
export function shelfFinish(brake: THREE.IUniform<number>) {
  return {
    key: 'coupe-stereo',
    compile(shader: THREE.WebGLProgramParametersWithUniforms) {
      shader.uniforms.soraStop = brake;
      shader.uniforms.soraEnamel = enamelLight;
      shader.vertexShader = `attribute vec3 _finish;
        varying vec3 vShelf;
      ` + shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vShelf = _finish;');
      shader.fragmentShader = `varying vec3 vShelf;
        uniform float soraStop;
        uniform vec2 soraEnamel;
      ` + shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vShelf.y;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vShelf.x;')
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
          if (soraEnamel.x > 0.) {
            vec3 shade = diffuseColor.rgb * (.27 - .14 * soraEnamel.y);
            vec3 reflection = .44 * max(vec3(0.),outgoingLight) * soraEnamel.x;
            vec3 lens = vec3(2.9,.092,.018) * soraStop * vShelf.z * vShelf.z;
            vec3 trim = shade + reflection / (1. + 2. * reflection);
            gl_FragColor = vec4((trim + lens) / soraEnamel.x, ${FITTING_ALPHA});
          }`);
    },
  };
}

export interface CoupeTrim {
  hatch?: THREE.BufferGeometry;
  valance?: THREE.BufferGeometry;
}

export async function loadCoupeTrim(base: string, build?: CarBuild): Promise<CoupeTrim> {
  // The lower moulding and stock tailpipe are one bake. A custom lower
  // paint scheme or a different exhaust keeps its own fittings visible.
  const [hatch, valance] = await Promise.all([
    !build || build.spoiler === 'stock' ? loadHatch(base) : undefined,
    !build || build.exhaust === 'stock' && build.lower === 'stock' ? loadValance(base) : undefined,
  ]);
  return { hatch, valance };
}

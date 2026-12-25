import type * as THREE from 'three';
import { buildingFinish } from './omote';

/** The merchant keeps one opaque batch. The negative material codes on its
 * mesh are blown glass, foil, straw and cord. Lithographs use Omote class 5. */
export function merchantFinish(night: { value: number }, labels: { value: THREE.Texture | null }) {
  const material = buildingFinish(night, labels);
  material.name = 'Shōtengai / sake merchant';
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + ':sakagura-1';
  const axis = 'varying vec3 merchantAxis;\n';
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.vertexShader = axis + 'uniform float omHasPrint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
        #include <begin_vertex>
        // The shop's long axis in view space. It follows the curve of the street.
        #ifdef USE_INSTANCING
          merchantAxis = normalize(mat3(modelViewMatrix) * instanceMatrix[0].xyz);
        #else
          merchantAxis = normalize(modelViewMatrix[0].xyz);
        #endif
        // Preserve the curtain, woven covers and unprinted paper on a failed load.
        if (_surface.z > 4.5 && omHasPrint < .5) {
          omSurface = vec3(.05,.07,4.);
          vColor.rgb *= _surface.y < .25 && _surface.x < .5
            ? vec3(.01,.027,.067) : vec3(.78,.64,.43);
        }
      `);
    shader.fragmentShader = axis +
      shader.fragmentShader.replace('#include <lights_physical_fragment>', /* glsl */ `
        if (omSurface.z < -2.5) {
          // Reed ends break up the hoops. Twist runs across the cord.
          vec2 rush = omP.xy * vec2(230.,12.);
          if (omSurface.z < -3.5) rush = vec2(omP.x + .82*omP.y,omP.y)*vec2(148.,51.);
          float fibres = omNoise(rush) - .5;
          float thread = 1. + (.58*fibres+.21*fleck) * (1.-smoothstep(.002,.024,footprint));
          diffuseColor.rgb *= thread;
          totalEmissiveRadiance *= thread;
        } else if (omSurface.z < -.5) {
          // Approximate the two long soft sources opposite the stock. Widen and
          // attenuate the highlight when a bottle is only a few pixels across.
          vec3 eye = normalize(vViewPosition);
          vec3 ray = reflect(-eye,normal);
          vec2 beam = vec2(dot(ray,merchantAxis),dot(ray,viewMatrix[1].xyz));
          float facing = max(0.,dot(eye,normal));
          float edge = pow(1.-min(facing,1.),4.);
          float blur = smoothstep(.001,.024,footprint);
          float width = .082+.20*blur;
          float arcade = 1.-smoothstep(.012,width,abs(beam.x-.58));
          float window = 1.-smoothstep(.08,.19+width,abs(beam.x+.41));
          float height = 1.-smoothstep(.29,.71,abs(beam.y));
          float strip = (1.-smoothstep(.014,width,abs(beam.y-.62)))
            * (1.-smoothstep(.10,.48,abs(beam.x+.32)));
          vec3 glint = (.19*arcade + .095*window)*vec3(.72,.85,1.)*(1.-.58*omNight)*height
            + strip*vec3(.46,.39,.32);
          totalEmissiveRadiance += glint*(1.-.81*blur)*(1.+edge)
            + vec3(.064,.078,.093)*edge;
        }
        #include <lights_physical_fragment>
      `);
  };
  return material;
}

import type * as THREE from 'three';
import type { DriverLikeness } from './driver-likeness';

/** Signed seat-space XYZ at 8 steps per mm for cast, 16 for guests. The fourth channel is the
 * short-range visibility baked from each face. Sample the undeformed
 * surface, before the seat adjustment, head turn and blink. */
export function fitSculpt(shader: THREE.WebGLProgramParametersWithUniforms, role: DriverLikeness, skin: boolean) {
  role.bind(shader, skin);
  shader.uniforms.soraSculptSkin = { value: skin };
  shader.vertexShader = /* glsl */ `
    uniform sampler2D soraSculpt;
    uniform float soraSculptReady, soraSculptSlot;
    uniform bool soraSculptSkin;
    varying float soraContact;
  ` + shader.vertexShader;
  shader.fragmentShader = 'varying float soraContact;\n' + shader.fragmentShader;
}

export const SEATED_SCULPT = /* glsl */ `
  soraContact = 1.;
  vec3 sculptShift = vec3(0.);
  vec2 mm = (soraPart.xy - vec2(-.3528,1.0858)) * vec2(1000.,-1000.);
  bool actorFit = soraActor >= 0.;
  float limitZ = actorFit ? -.216 : -.194;
  // The brow roots sit on the raised orbital ridge. They need both
  // the resting shape and its expression. Lashes travel on the lids.
  bool browRoot = actorFit && soraFibre.w > 4.5 && soraFibre.w < 5.5;
  if (soraSculptReady > .5 && (soraSculptSkin || browRoot || soraFibre.w < -.5)
      && abs(mm.x) < 92. && mm.y > -31. && mm.y < 141.
      && soraPart.z > limitZ && soraPart.z < -.07) {
    float id = soraSculptSlot;
    vec2 cell = vec2(mod(id,4.),floor(id*.25));
    // Seat each crown against the upper jaw. The outer lip rolls
    // independently over the fixed arch during a smile.
    vec2 sampleAt = soraFibre.w < -1.5 ? vec2(mm.x*.6,73.) : mm;
    vec2 coord = cell*vec2(192.,176.) + sampleAt + vec2(96.5,32.5);
    vec4 shape = textureLod(soraSculpt,coord / vec2(768.,352.),0.);
    float frontWeight = smoothstep(limitZ,actorFit ? -.157 : -.147,soraPart.z);
    float scale = actorFit ? .000125 : .0000625;
    sculptShift = (shape.rgb*255.-128.) * (scale*frontWeight);
    if (actorFit && soraSculptSkin && mm.y < 17. && abs(abs(mm.x)-31.52)<16.) {
      // The upper tarsal fold tucks behind the brow as the lid rises.
      // Hold the attachment to the moving surface fixed. Below the
      // lower lashes the cheek pushes up a broader cushion on a smile.
      float x = abs(mm.x)-31.52;
      vec2 edges = eyeEdges(x);
      float above = -mm.y - edges.x - 1.74;
      float below = mm.y + edges.y - 1.46;
      float weight = smoothstep(-12.,-5.,x)*(1.-smoothstep(8.,14.,x));
      float crease = above - .32 - soraLidArc.z - .053*x - .11*sign(mm.x);
      float open = (1.-driverClosure())*soraLidArc.w;
      float fold = smoothstep(.12,1.4,above)*open *
        (.26*exp(-.65*(crease-1.7)*(crease-1.7)) - .47*exp(-1.36*crease*crease));
      float pad = below - 2.15 + .017*x*x - .75*cheekSquint();
      float cushion = smoothstep(.28,1.64,below)*(.14+.74*cheekSquint())
        * (exp(-.34*pad*pad)-.45*exp(-.62*(pad-1.9)*(pad-1.9)));
      sculptShift.z += .001*frontWeight*weight*(fold+cushion);
    }
    transformed += sculptShift*soraSeatFrame.w;
    soraContact = mix(1.,shape.a,frontWeight);
  }
`;

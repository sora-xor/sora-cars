import * as THREE from 'three';
import type { CarBuild } from '../game/car-builds';
import { BODY_SPECS } from '../game/three/period-cars/bodies';
import type { lampBounds } from './car-inspection';

/** Lamps and their spill share the same frame as the rotating stage.
 * Each box is folded onto +X and measured after applying the stance. */
export function studioLamps() {
  const uniforms = {
    studioHead: { value: new THREE.Vector4() }, studioStop: { value: new THREE.Vector4() },
    studioPlate: { value: new THREE.Vector3() }, studioBulb: { value: new THREE.Color() },
    studioLamp: { value: new THREE.Vector2() }, studioBrake: { value: 0 }, studioTint: { value: 1 },
  };
  function fit(build: CarBuild, bounds: ReturnType<typeof lampBounds>) {
    const { front, rear, plate } = bounds;
    const lamp = (target: THREE.Vector4, box: THREE.Box3, z: number, width: number) => {
      const centre = box.getCenter(new THREE.Vector3());
      target.set(box.min.x + width/2, centre.y, z, width/2);
    };
    const head = uniforms.studioHead.value;
    lamp(head, front, front.max.z, front.max.x - front.min.x);
    // Only the outboard reflector carries the dipped beam, even behind
    // the single long glass of the Hokuto.
    if (build.body !== 'hachiroku' && build.body !== 'hibari') {
      head.x += BODY_SPECS[build.body].head.kind === 'popup' ? .085 : head.w * .5;
      head.w *= .5;
    }
    // The coupe's outside amber corner is passive. The other shells
    // supply the ruby covers separately from turn and reverse lenses.
    lamp(uniforms.studioStop.value, rear, rear.min.z, (rear.max.x - rear.min.x) * (build.body === 'hachiroku' ? .77 : 1));
    plate.getCenter(uniforms.studioPlate.value);
    uniforms.studioBulb.value.set(build.headlights === 'yellow' ? 0xffb93d : 0xffe5be);
    uniforms.studioTint.value = build.tails === 'smoked' ? .56 : 1;
  }
  return { fit, uniforms };
}

export const STUDIO_LAMPS = /* glsl */ `
  uniform vec4 studioHead, studioStop;
  uniform vec3 studioPlate, studioBulb;
  uniform vec2 studioLamp;
  uniform float studioBrake, studioTint;
  vec3 lampPower(bool front) {
    return front ? studioBulb * studioLamp.y
      : vec3(1.,.013,.006) * studioTint * (.53*studioLamp.y + 1.58*studioBrake);
  }
`;

// Approximate the emitting face as a strip with finite width. The close
// return on a rolled lip follows the half vector, the softer spill on
// black mouldings follows the surface. Only the nearest side contributes.
export const STUDIO_SPILL = /* glsl */ `
  vec3 deckPosition = (cameraPosition - vViewPosition * mat3(viewMatrix)) * mat3(studioFrame);
  vec3 litBead = studioLight;
  if (abs(deckPosition.z) > 1.25 && studioLamp.y + studioBrake > 0.) {
    bool front = deckPosition.z > 0.;
    vec4 strip = front ? studioHead : studioStop;
    vec3 delta = strip.xyz - vec3(abs(deckPosition.x),deckPosition.yz);
    delta.x -= clamp(.79*delta.x,-strip.w*.88,strip.w*.88);
    delta.x *= sign(deckPosition.x);
    float d2 = dot(delta,delta);
    float fade = (1. - smoothstep(.04,.21,d2)) / (1. + 108.*d2);
    // Shield the back of the reflector and the return inside the arch.
    fade *= 1. - smoothstep(.046,.122,front ? delta.z : -delta.z);
    vec3 source = lampPower(front) * fade;
    vec3 L = normalize(mat3(viewMatrix) * mat3(studioFrame) * (delta + vec3(0.,0.,front ? .024 : -.024)));
    vec3 H = normalize(L + normalize(vViewPosition));
    float nh = max(0.,dot(normal,H));
    float gloss = pow(nh,mix(89.,8.,roughnessFactor));
    float wrap = .19 + .81*max(.0,dot(normal,L));
    gl_FragColor.rgb += source * (.013 + .23*wrap * diffuseColor.rgb + .097*gloss*wrap);
    litBead += source * 1.47;
  }
`;

// Pin the two downlights to the actual plate. On the coupe the lights
// face inwards from either side of the recess, on a saloon from above it.
export const PLATE_LIGHT = /* glsl */ `
  if (deckPosition.z < 0. && studioLamp.y > 0.) {
    vec2 q = deckPosition.xy - studioPlate.xy;
    vec2 toLight = vec2(abs(q.x),q.y) - (sideLights ? vec2(.191,.006) : vec2(.093,.099));
    float light = .0048 / (.0045 + dot(toLight,toLight));
    gl_FragColor.rgb += diffuseColor.rgb * vec3(1.,.76,.48) * (.061 + .83*light);
  }
`;

// The measured cover also contains the front indicators. Keep light
// inside the two open windows of the actual Kohaku insert. The reverse
// pane has its own silver backing and never carries the brake signal.
export const COUPE_COVER = /* glsl */ `
  vec3 eye = normalize(vViewPosition * mat3(viewMatrix) * mat3(studioFrame));
  vec3 point = studioPoint;
  eye.x *= sign(point.x);
  point.x = abs(point.x);
  bool rear = point.z < 0.;
  bool amber = !rear || point.x > .632;
  bool clear = rear && abs(point.x - .463) < .04 && point.y < .663;
  vec2 uv = rear ? point.xy : vec2(point.x - .73*point.z,point.y);
  vec2 pitch = vec2(965.,662.);
  vec2 phase = (uv - .003*eye.xy) * pitch;
  vec2 detail = 1. - smoothstep(vec2(1.5),vec2(4.3),fwidth(phase));
  vec2 flute = cos(phase) * detail;
  float facets = .22*flute.x + .17*flute.y + .14*flute.x*flute.y;
  vec3 optic;
  if (amber || clear) {
    vec3 reflector = clear ? vec3(.54,.57,.61) : vec3(.97,.208,.009);
    float horizon = .5+.5*cos(148.*point.y-3.6*eye.y+.56*flute.x);
    optic = reflector * (.13 + .17*horizon + .19*(1.-studioLamp.y)) * (1.+facets);
  } else {
    float centre = point.x < .463 ? .38 : .546;
    vec2 fromCup = point.xy - vec2(centre,.693);
    vec2 ray = eye.xy / max(.57,-eye.z) + sin(phase)*detail*vec2(.16,.084);
    vec2 coil = fromCup - .023 * ray;
    vec2 cup = (fromCup - .04 * ray) * vec2(14.2,25.);
    float bore = length(cup);
    float rim = exp2(-21.*abs(bore-.86));
    float hot = exp2(-dot(coil,coil) * (4360. - 1800.*studioBrake));
    vec2 wire = coil * vec2(142.,532.);
    float filament = exp2(-dot(wire,wire));
    float flood = exp2(-dot(cup,cup)*(1.7-.92*studioBrake));
    float power = studioTint * (.31 + .98*studioLamp.y + 1.88*studioBrake);
    float beam = .36 + .64*smoothstep(.31,.97,-eye.z);
    optic = vec3(.22,.002,.006)*studioTint*(.77+.26*cos(17.*bore)+.68*rim);
    optic += power*beam*(vec3(1.,.012,.003)*(.054+.52*flood+.19*rim)
      + vec3(1.56,.064,.012)*hot + vec3(3.8,.89,.28)*filament);
    optic *= 1. + facets;
  }
  vec3 polished = totalSpecular;
  #ifdef USE_CLEARCOAT
    polished += material.clearcoat * (clearcoatSpecularDirect + clearcoatSpecularIndirect);
  #endif
  gl_FragColor.rgb = optic + polished / (1. + .22*polished);
`;

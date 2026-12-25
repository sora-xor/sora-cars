import * as THREE from 'three';
import type { RealFrame } from './frame';
import { LOW_BEAM_GLSL } from './wet-lights';

/** The street capture omits moving vehicles. Fill that hole with the four
 * nearest cars' positions, body colours and live lamps. */
const count = 4;
const sources = { value: Array.from({ length: count }, () => new THREE.Vector4()) };
const directions = { value: Array.from({ length: count }, () => new THREE.Vector3()) };
const liveries = { value: Array.from({ length: count }, () => new THREE.Color()) };
const bulbs = { value: Array.from({ length: count }, () => new THREE.Color()) };
const distance = new Float32Array(count);
const slots = new Int32Array(count);
const cached: string[] = [];
const position = new THREE.Vector3();
const focus = new THREE.Vector3();

export function updateMovingLights(frame: RealFrame, braking: readonly number[], colours: readonly string[]) {
  distance.fill(38 * 38);
  for (const source of sources.value) source.w = 0;
  const player = frame.cars[frame.playerSlot];
  if (!player) return;
  focus.setFromMatrixPosition(player.matrixWorld);
  for (let slot = 0; slot < frame.cars.length; slot++) {
    const car = frame.cars[slot];
    // A bumper camera hides its own body, but the lamps still shine on
    // the paint and windows ahead. Other invisible vehicles have retired
    // or faded from the race camera and must not contribute.
    if (!car || (!car.visible && !(frame.view === 'bumper' && slot === frame.playerSlot))) continue;
    const matrix = car.matrixWorld;
    position.setFromMatrixPosition(matrix);
    const d = position.distanceToSquared(focus);
    let index = count - 1;
    if (d >= distance[index]!) continue;
    while (index > 0 && d < distance[index - 1]!) {
      distance[index] = distance[index - 1]!;
      slots[index] = slots[index - 1]!;
      index--;
    }
    distance[index] = d;
    slots[index] = slot;
  }
  for (let index = 0; index < count && distance[index]! < 38 * 38; index++) {
    const slot = slots[index]!;
    const car = frame.cars[slot]!, matrix = car.matrixWorld;
    // Follow the pitch of the chassis as in placeHeadlights.
    position.set(0, .68, 0).applyMatrix4(matrix);
    directions.value[index]!.setFromMatrixColumn(matrix, 2).normalize();
    sources.value[index]!.set(position.x, position.y, position.z, 1 + (braking[slot] ?? 0));
    bulbs.value[index]!.setHex(car.userData.build?.headlights === 'yellow' ? 0xffd27a : 0xffedc3);
    const hex = colours[slot] ?? '#8a8a8a';
    if (hex !== cached[index]) {
      liveries.value[index]!.set(hex);
      cached[index] = hex;
    }
  }
}

export function movingLightUniforms(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.soraTraffic = sources;
  shader.uniforms.soraForward = directions;
  shader.uniforms.soraLivery = liveries;
  shader.uniforms.soraBulb = bulbs;
}

// Resolve the two headlamps in the clear coat. The broad component illuminates paint
// in the path of the beam. Behind the source only the red running lights spill out.
export const MOVING_LIGHT_GLSL = /* glsl */ `
  ${LOW_BEAM_GLSL}
  uniform vec4 soraTraffic[${count}];
  uniform vec3 soraForward[${count}];
  uniform vec3 soraLivery[${count}];
  uniform vec3 soraBulb[${count}];
  vec3 trafficLight(vec3 world, vec3 n, vec3 ray, vec3 pigment, float dusk, float rough, inout vec3 field) {
    vec3 colour = vec3(0.);
    float nearest = 13.;
    vec4 reflected = vec4(0.);
    for (int i = 0; i < ${count}; i++) {
      // The CPU ranks the active cars first and clears every unused slot.
      float level = soraTraffic[i].w;
      if (level < .5) break;
      vec3 delta = world - soraTraffic[i].xyz;
      float d2 = dot(delta,delta);
      if (d2 > 784.) continue;
      vec3 axis = soraForward[i];
      float along = dot(delta,axis);
      // Find the closest approach of the reflected ray to the long axis
      // between the axles. The soft silhouette narrows above the beltline.
      // Suppress the receiver itself, including wheel arches and mirrors.
      vec3 side = normalize(vec3(axis.z,0.,-axis.x));
      float crossCar = dot(delta,side);
      if (d2 < 169. && (abs(crossCar) > 1.01 || abs(along) > 2.32)) {
        float turn = dot(ray,axis);
        float at = clamp((along - dot(delta,ray) * turn) / max(.001,1. - turn*turn), -1.29,1.29);
        vec3 fromAxis = delta - axis * at;
        float travel = -dot(fromAxis, ray);
        if (travel > .06 && travel < nearest) {
          vec3 miss = fromAxis + ray * travel;
          // A section through the flank in the passing car's own frame.
          // The side glass ends at the sloping A and C pillars. The old
          // cylindrical proxy also reflected glass over the bonnet.
          vec3 up = cross(axis,side);
          float height = dot(miss,up);
          float z = at + dot(axis,miss);
          float spread = .049 + travel * (.021 + .44 * rough * rough);
          float rise = clamp((height - .15) / .43,0.,1.);
          float post = max(z - .78 + .68 * rise, -1.82 - z + .82 * rise);
          float roof = max(post, max(height - .59, abs(dot(side,miss)) - .81 + .19 * rise));
          float lower = max(height - .16, max(abs(z) - 2.05, abs(dot(side,miss)) - .82));
          float tyre = length(vec2(abs(z) - 1.2,height + .39));
          float sill = min(tyre - .295, -height - .445);
          float edge = max(min(roof,lower),sill);
          float cover = (1. - smoothstep(-spread,spread,edge)) * (1. - smoothstep(5.,13.,travel));
          if (cover > 0.) {
            float trim = max(abs(height - .347) - .159,post + .075);
            float pane = 1. - smoothstep(-spread,spread,trim);
            float flank = 1. - turn * turn;
            float wheel = (1. - smoothstep(.31 - spread,.31 + spread,tyre)) * flank;
            vec3 body = soraLivery[i] * mix(.72,.25,dusk) * smoothstep(-.56,.07,height);
            body = mix(body,vec3(.024,.034,.049) + .13 * field,pane);
            body = mix(body,vec3(.008) + .12 * (1. - smoothstep(.04,.24,tyre)),wheel);
            reflected = vec4(body,.86 * cover);
            nearest = travel;
          }
        }
      }
      if (abs(along) < 2.15) continue;
      bool head = along > 0.;
      float brake = level - 1.;
      // In full daylight the reflected body still matters, but only a
      // braking car viewed from behind has any bulb energy to integrate.
      if (dusk == 0. && (head || brake == 0.)) continue;
      vec3 beam = head ? soraBulb[i] * dusk : vec3(1.,.022,.009) * (.16 * dusk + .89 * brake);
      // Match the two hot lobes and the upper cutoff used by the rain and
      // volume, retaining a softer return from the outer edge of the lamp.
      if (head) {
        vec3 p = vec3(crossCar, dot(delta,cross(axis,side)), along - 2.);
        beam *= .17 + .94 * lowBeamPair(p,.66);
      }
      vec3 aim = head ? axis : -axis;
      vec3 offset = side * (head ? .66 : .565);
      for (int k = 0; k < 2; k++) {
        vec3 travel = delta - 2. * aim + (k == 0 ? offset : -offset);
        float r2 = max(.01, dot(travel,travel));
        vec3 dir = travel * inversesqrt(r2);
        float cone = dot(dir,aim);
        float fall = smoothstep(head ? .82 : .34, .985, cone);
        if (head) fall *= 1. - smoothstep(.03,.29,dir.y - aim.y);
        float incidence = max(0.,-dot(n, dir));
        float mirror = exp2(-168. * max(0., 1. + dot(ray, dir)));
        colour += beam * (fall * smoothstep(0.,.48,r2) / (4. + r2))
          * (1.9 * incidence * pigment + 5.5 * mirror);
      }
    }
    field = mix(field,reflected.rgb,reflected.a);
    return colour;
  }
`;

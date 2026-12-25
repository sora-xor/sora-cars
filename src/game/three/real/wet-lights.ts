import * as THREE from 'three';
import type { LampMount, TailStreaks } from '../tail-streaks';
import type { RealFrame } from './frame';

// One pair for the driver and up to seven others. A single set of uniforms
// is shared by the falling rain, fine tyre mist and ballistic droplets.
const PAIRS = 8;
type WetFrame = Pick<RealFrame, 'camera' | 'cars' | 'playerSlot' | 'night'>;
type LampMotion = { readonly speed: number; readonly slip?: number };
export type WetTails = Pick<ReturnType<typeof createWetLights>, 'clearTails' | 'addTail'>;

/** Velocity of a lamp in world metres per second. Use the car's actual
 * travel, including slip, even if the lights have just come into range. */
export function lampVelocity(out: THREE.Vector3, car: THREE.Object3D, motion?: LampMotion) {
  const speed = motion && Number.isFinite(motion.speed) ? THREE.MathUtils.clamp(motion.speed, -110, 110) : 0;
  const slip = motion?.slip && Number.isFinite(motion.slip) ? motion.slip : 0;
  return out.set(-Math.sin(slip), 0, Math.cos(slip)).applyQuaternion(car.quaternion).multiplyScalar(speed);
}

// Rebuild the chassis frame once per pair. The targets already dip 65 cm
// in 18 m, and the same dip is part of lowBeamPair in the shader.
export function lowBeamFrame(left: THREE.SpotLight, right: THREE.SpotLight, centre: THREE.Vector3,
  axis: THREE.Vector3, side: THREE.Vector3, up: THREE.Vector3) {
  centre.lerpVectors(left.position, right.position, .5);
  side.subVectors(right.position, left.position);
  const spacing = side.length();
  if (spacing > .01) {
    side.divideScalar(spacing);
    axis.subVectors(left.target.position, left.position).normalize();
    up.crossVectors(axis, side).normalize();
    axis.addScaledVector(up, .65 / 18).normalize();
  }
  return spacing;
}

export function beamReach(frame: Pick<WetFrame, 'cars' | 'playerSlot'>, slot: number, range: number,
  centre: THREE.Vector3, axis: THREE.Vector3, side: THREE.Vector3, gap: THREE.Vector3) {
  // A car in line with the beams intercepts light beyond its rear axle.
  // Ease out of the shadow as it changes lanes or crests the next hill.
  let end = range;
  for (let i = 0; i < frame.cars.length; ++i) {
    const car = frame.cars[i]!;
    if (i === slot || (!car.visible && i !== frame.playerSlot)) continue;
    gap.subVectors(car.position, centre);
    const z = gap.dot(axis);
    if (z < 1.5 || z > range + 2) continue;
    const x = gap.dot(side);
    const h = gap.lengthSq() - x * x - z * z;
    const open = Math.max(THREE.MathUtils.smoothstep(Math.abs(x), .48, 1.8),
      THREE.MathUtils.smoothstep(h, 1.4, 5.));
    end = Math.min(end, THREE.MathUtils.lerp(z - 1.4, range, open));
  }
  return end;
}

export function createWetLights(velocity = new THREE.Vector3(), viewport = new THREE.Vector2(1280, 720)) {
  const vectors = () => Array.from({ length: PAIRS }, () => new THREE.Vector4());
  const uniforms = {
    wetViewport: { value: viewport },
    wetCameraVelocity: { value: velocity },
    wetCameraTurn: { value: new THREE.Vector3() },
    wetPairCount: { value: 0 },
    wetCentre: { value: vectors() }, // xyz lamp midpoint, w half separation
    wetAxis: { value: vectors() },   // forward, throw
    wetSide: { value: vectors() },   // local right, distance to traffic
    wetBulb: { value: vectors() },   // linear colour, relative power
    wetBeamVelocity: { value: Array.from({ length: PAIRS }, () => new THREE.Vector3()) },
    wetTailCount: { value: 0 },
    wetTailCentre: { value: vectors() }, // xyz midpoint, w half separation
    wetTailAxis: { value: vectors() },   // rearward normal, emitted radiance
    wetTailSide: { value: vectors() },   // across the lens, half width
    wetTailVelocity: { value: Array.from({ length: PAIRS }, () => new THREE.Vector3()) },
  };
  const centre = new THREE.Vector3(), axis = new THREE.Vector3(), side = new THREE.Vector3();
  const gap = new THREE.Vector3(), bulb = new THREE.Color();

  // Laid alongside the road reflections. Use this frame's lamp state even
  // for water shed before the driver braked, and when headlights are off.
  const owners: THREE.Object3D[] = [];
  function clearTails() { uniforms.wetTailCount.value = 0; owners.length = 0; }
  function tailIndex(car: THREE.Object3D) { return owners.indexOf(car); }
  function addTail(car: THREE.Object3D, mount: LampMount, radiance: number, velocity?: THREE.Vector3) {
    if (!(radiance > 0) || uniforms.wetTailCount.value >= PAIRS) return;
    const i = uniforms.wetTailCount.value++;
    owners[i] = car;
    centre.set(0, mount.y, mount.z).applyMatrix4(car.matrix);
    axis.set(0, 0, Math.sign(mount.z) || -1).applyQuaternion(car.quaternion);
    side.set(1, 0, 0).applyQuaternion(car.quaternion);
    uniforms.wetTailCentre.value[i]!.set(centre.x, centre.y, centre.z, mount.x);
    uniforms.wetTailAxis.value[i]!.set(axis.x, axis.y, axis.z, radiance);
    uniforms.wetTailSide.value[i]!.set(side.x, side.y, side.z, mount.halfWidth);
    const travel = uniforms.wetTailVelocity.value[i]!;
    if (velocity) travel.copy(velocity);
    else travel.set(0, 0, 0);
  }

  function update(lights: readonly THREE.SpotLight[], frame: WetFrame, mounts: Pick<TailStreaks, 'mountsOf'>,
    motions?: readonly LampMotion[]) {
    uniforms.wetPairCount.value = 0;
    const [left, right] = lights;
    if (!frame.camera || !left?.visible || !right?.visible || left.intensity <= 1 || left.distance <= 0) return;
    const power = Math.min(2, left.intensity / 1500);
    const night = THREE.MathUtils.smoothstep(frame.night, .18, .95);

    function add(slot: number, width: number, range: number, gain: number) {
      const end = beamReach(frame, slot, range, centre, axis, side, gap);
      const index = uniforms.wetPairCount.value++;
      uniforms.wetCentre.value[index]!.set(centre.x, centre.y, centre.z, width);
      uniforms.wetAxis.value[index]!.set(axis.x, axis.y, axis.z, range);
      uniforms.wetSide.value[index]!.set(side.x, side.y, side.z, end);
      uniforms.wetBulb.value[index]!.set(bulb.r, bulb.g, bulb.b, gain * power);
      const travel = uniforms.wetBeamVelocity.value[index]!;
      const car = frame.cars[slot];
      if (car) lampVelocity(travel, car, motions?.[slot]);
      else travel.set(0, 0, 0);
    }

    const spacing = lowBeamFrame(left, right, centre, axis, side, gap);
    if (spacing > .01) {
      bulb.copy(left.color);
      add(frame.playerSlot, .5 * spacing, left.distance, 1);
    }
    if (!night) return;
    // The race groups are direct children of the world. Read their current
    // poses before Three updates matrixWorld for this frame's first draw.
    for (let i = 0; i < frame.cars.length && uniforms.wetPairCount.value < PAIRS; ++i) {
      const car = frame.cars[i]!;
      if (!car.visible || i === frame.playerSlot) continue;
      const distance = car.position.distanceTo(frame.camera.position);
      if (distance >= 46) continue;
      const mount = mounts.mountsOf(car).head;
      const front = Math.sign(mount.z) || 1;
      centre.set(0, mount.y, mount.z).applyQuaternion(car.quaternion).add(car.position);
      axis.set(0, 0, front).applyQuaternion(car.quaternion);
      side.set(front, 0, 0).applyQuaternion(car.quaternion);
      bulb.setHex(car.userData.build?.headlights === 'yellow' ? 0xffd27a : 0xffedc3);
      add(i, mount.x, 22, night * (1 - THREE.MathUtils.smoothstep(distance, 24, 46)));
    }
  }
  return { uniforms, update, clearTails, addTail, tailIndex };
}

/** Reuse the plume's live uniform objects in its child droplet material. */
export function wetLightUniforms(light: Record<string, THREE.IUniform>) {
  return {
    wetViewport: light.wetViewport!, wetCameraVelocity: light.wetCameraVelocity!, wetPairCount: light.wetPairCount!,
    wetCameraTurn: light.wetCameraTurn!, wetBeamVelocity: light.wetBeamVelocity!, wetTailVelocity: light.wetTailVelocity!,
    wetCentre: light.wetCentre!, wetAxis: light.wetAxis!, wetSide: light.wetSide!, wetBulb: light.wetBulb!,
    wetTailCount: light.wetTailCount!, wetTailCentre: light.wetTailCentre!,
    wetTailAxis: light.wetTailAxis!, wetTailSide: light.wetTailSide!,
  };
}

// The same two lobes light particles and the mist integrated along the view
// ray. In car coordinates the cutoff dips 65 cm over an 18 metre throw.
export const LOW_BEAM_GLSL = /* glsl */ `
float lowBeamPair(vec3 p, float halfWidth) {
  vec2 x = (p.x + vec2(-halfWidth, halfWidth)) / (.115 + .167 * p.z);
  float y = (p.y + .036 * p.z) / (.091 + .071 * p.z);
  vec2 lobes = exp2(-1.6 * x * x);
  return (lobes.x + lobes.y) * exp2(-1.6 * y * y);
}
`;

// Shared by the airborne droplets and their reflection in the water.
export const WET_TAIL_PAIR_GLSL = /* glsl */ `
float wetTailPair(vec3 d, vec3 view, float halfGap, vec4 axis, vec4 side) {
  float r2 = dot(d, d);
  float z = dot(d, axis.xyz);
  if (r2 >= 49. || z <= 0.) return 0.;
  float lateral = dot(d, side.xyz);
  float height = dot(d, cross(side.xyz, axis.xyz));
  vec2 offset = vec2(-halfGap, halfGap);
  vec2 x = (lateral + offset) / (.14 + side.w + .43 * z);
  float y = (height + .065 * z) / (.34 + .32 * z);
  vec2 shape = exp2(-1.4 * x * x - 1.2 * y * y);
  // Evaluate the angle from each actual lens through the drop to
  // the eye. An off-axis drop sees the same lamp but sends less back.
  vec2 range2 = max(vec2(0.), r2 + halfGap * halfGap + 2. * lateral * offset);
  vec2 facing = max(vec2(0.), -(dot(d, view) + offset * dot(side.xyz, view)) * inversesqrt(range2 + .04));
  // Water throws most of the light it scatters onward, so drops between the
  // lamp and the eye burn while those merely lit from above stay dim.
  vec2 f2 = facing * facing;
  vec2 phase = .2 + .5 * f2 + 1.45 * f2 * f2 * f2 * f2;
  float reach = smoothstep(0., .31, z) * (1. - smoothstep(9., 49., r2));
  return axis.w * reach * dot(shape, phase / (1. + .64 * range2));
}
`;

export const WET_LIGHT_GLSL = /* glsl */ `
${WET_TAIL_PAIR_GLSL}
${LOW_BEAM_GLSL}
uniform vec3 wetCameraVelocity, wetCameraTurn;
uniform vec2 wetViewport;
uniform int wetPairCount;
uniform vec4 wetCentre[${PAIRS}], wetAxis[${PAIRS}], wetSide[${PAIRS}], wetBulb[${PAIRS}];
uniform int wetTailCount;
uniform vec4 wetTailCentre[${PAIRS}], wetTailAxis[${PAIRS}], wetTailSide[${PAIRS}];
#ifdef WET_RAIN_SHUTTER
uniform vec3 wetBeamVelocity[${PAIRS}], wetTailVelocity[${PAIRS}];
#endif

// Each rear lens lights a short, wide lobe. The two lobes overlap further
// down the wake. Droplets between the lamp and the eye scatter most strongly.
vec3 tailOnWater(vec3 world, vec3 view) {
  float sum = 0.;
  for (int i = 0; i < wetTailCount; ++i) {
    vec4 centre = wetTailCentre[i], axis = wetTailAxis[i];
    vec3 d = world - centre.xyz;
    #ifdef WET_RAIN_SHUTTER
    d += wetTailVelocity[i] * rainElapsed;
    #endif
    sum += wetTailPair(d, view, centre.w, axis, wetTailSide[i]);
  }
  return vec3(1., .026, .014) * sum;
}

vec3 beamOnWater(vec3 world, vec3 view) {
  vec3 sum = vec3(0.);
  for (int i = 0; i < wetPairCount; ++i) {
    vec4 source = wetCentre[i], axis = wetAxis[i], side = wetSide[i];
    vec3 d = world - source.xyz;
    #ifdef WET_RAIN_SHUTTER
    d += wetBeamVelocity[i] * rainElapsed;
    #endif
    float z = dot(d, axis.xyz);
    if (z <= 0. || z > side.w + .75) continue;
    vec3 p = vec3(dot(d, side.xyz), dot(d, cross(axis.xyz, side.xyz)), z);
    if (abs(p.x) > source.w + .23 + .37 * z || abs(p.y + .036 * z) > .2 + .16 * z) continue;
    float shape = lowBeamPair(p, source.w);
    float fade = (1. - smoothstep(.5 * axis.w, axis.w, z)) * (1. - smoothstep(side.w - .75, side.w + .75, z));
    // Forward scattering into the lens is stronger than the light sent
    // back to the following driver. Bound the near field at the bulbs.
    float facing = max(0., -dot(axis.xyz, view));
    float phase = 1. + 3.5 * facing * facing * facing * facing;
    sum += wetBulb[i].rgb * (wetBulb[i].a * phase * shape * fade * 19. / (11. + z * z));
  }
  return sum / (1. + .28 * max(sum.r, max(sum.g, sum.b)));
}
`;

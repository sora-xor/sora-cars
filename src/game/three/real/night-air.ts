import * as THREE from 'three';
import type { TailStreaks } from '../tail-streaks';
import type { RealFrame } from './frame';
import { beamReach, LOW_BEAM_GLSL } from './wet-lights';
import { MIST_HEIGHT, type RealFog } from './light-fog';

// One entry per pair of low beams, enough for the other seven grid slots.
const MAX_PAIRS = 7, MAX_POOLS = 6;
type Traffic = Pick<RealFrame, 'cars' | 'playerSlot' | 'night' | 'rain' | 'wetness' | 'lamps'>;

export function createNightAir() {
  const vectors = () => Array.from({ length: MAX_PAIRS }, () => new THREE.Vector4());
  const uniforms = {
    nightAir: { value: new THREE.Vector3() },
    roadUp: { value: new THREE.Vector3() },
    pairCount: { value: 0 },
    poolCount: { value: 0 },
    poolLamp: { value: Array.from({ length: MAX_POOLS }, () => new THREE.Vector4()) },
    poolTint: { value: Array.from({ length: MAX_POOLS }, () => new THREE.Color()) },
    pairCentre: { value: vectors() },
    pairForward: { value: vectors() },
    pairSide: { value: vectors() },
    pairStop: { value: new Float32Array(MAX_PAIRS) },
  };
  const localToView = new THREE.Matrix4(), point = new THREE.Vector3();
  const axis = new THREE.Vector3(), side = new THREE.Vector3(), gap = new THREE.Vector3();
  function reset() {
    uniforms.pairCount.value = uniforms.poolCount.value = 0;
    uniforms.nightAir.value.set(0, 0, 0);
  }

  function update(frame: Traffic, mounts: Pick<TailStreaks, 'mountsOf'> | undefined, view: THREE.Matrix4,
    fog: RealFog, strength: number) {
    const dusk = THREE.MathUtils.smoothstep(frame.night, .18, .95);
    const night = dusk * strength;
    if (!dusk) return;
    // Keep the low bank of mist parallel to the road on climbs. The camera
    // height is measured from the road, even in the bonnet and aerial views.
    const car = frame.cars[frame.playerSlot];
    const normal = uniforms.roadUp.value.set(0, 1, 0);
    if (car) normal.transformDirection(car.matrixWorld);
    normal.transformDirection(view);
    const wet = .58 * frame.rain + .42 * frame.wetness;
    uniforms.nightAir.value.set(night * (.28 + .72 * wet) * fog.mist, fog.cameraHeight, 1 + dusk * (.32 + .68 * wet));
    // Light heads are the same sources as the street pools. Work in
    // metres in camera space so the halo follows the fixture through cuts.
    if (night && fog.mist > 0) for (const lamp of frame.lamps) {
      if (lamp.intensity <= 0) continue;
      point.copy(lamp.position).applyMatrix4(view);
      if (point.z > 4 || point.lengthSq() > 48 * 48) continue;
      const i = uniforms.poolCount.value++;
      const fade = 1 - THREE.MathUtils.smoothstep(point.length(), 24, 48);
      uniforms.poolLamp.value[i]!.set(point.x, point.y, point.z, fade * Math.min(lamp.intensity, 1200) / 620);
      uniforms.poolTint.value[i]!.copy(lamp.color);
      if (uniforms.poolCount.value === MAX_POOLS) break;
    }
    if (!mounts || !night) return;

    for (let i = 0; i < frame.cars.length && uniforms.pairCount.value < MAX_PAIRS; i++) {
      const group = frame.cars[i]!;
      if (!group.visible || i === frame.playerSlot) continue;
      localToView.multiplyMatrices(view, group.matrixWorld);
      const distance = point.setFromMatrixPosition(localToView).length();
      if (distance >= 46) continue;
      const head = mounts.mountsOf(group).head;
      point.set(0, head.y, head.z).applyMatrix4(group.matrixWorld);
      axis.set(0, 0, Math.sign(head.z) || 1).transformDirection(group.matrixWorld);
      side.set(1, 0, 0).transformDirection(group.matrixWorld);
      const slot = uniforms.pairCount.value++;
      uniforms.pairStop.value[slot] = beamReach(frame, i, 22, point, axis, side, gap);
      const fade = 1 - THREE.MathUtils.smoothstep(distance, 24, 46);
      point.applyMatrix4(view);
      uniforms.pairCentre.value[slot]!.set(point.x, point.y, point.z, fade * night * (.65 + .9 * wet));
      axis.transformDirection(view);
      uniforms.pairForward.value[slot]!.set(axis.x, axis.y, axis.z, head.x);
      side.transformDirection(view);
      uniforms.pairSide.value[slot]!.set(side.x, side.y, side.z, group.userData.build?.headlights === 'yellow' ? 1 : 0);
    }
  }
  return { uniforms, update, reset };
}

export const NIGHT_AIR_GLSL = /* glsl */ `
${LOW_BEAM_GLSL}
uniform vec3 nightAir; // wet ground mist, camera height, headlamp scatter gain
uniform vec3 roadUp;
uniform int pairCount;
uniform int poolCount;
uniform vec4 poolLamp[${MAX_POOLS}];
uniform vec3 poolTint[${MAX_POOLS}];

// Approximate the integral through a four-metre pool with its visible
// chord and the density at the closest illuminated point. A wall or
// roof ending the ray before the pool gets no light from behind it.
vec3 lampMist(vec3 ray, float metres) {
  vec3 sum = vec3(0.);
  for (int i = 0; i < poolCount; ++i) {
    vec4 lamp = poolLamp[i];
    float along = dot(ray, lamp.xyz);
    vec3 offset = lamp.xyz - along * ray;
    float d2 = dot(offset, offset);
    if (d2 >= 16. || along > metres + 4. || along < -4.) continue;
    float halfChord = sqrt(16. - d2);
    vec2 span = vec2(max(0., along - halfChord), min(metres, along + halfChord));
    if (span.x >= span.y) continue;
    vec3 sampleAt = ray * clamp(along, span.x, span.y);
    vec3 toLamp = lamp.xyz - sampleAt;
    float down = smoothstep(-.8, .6, dot(toLamp, volumeUp));
    if (down == 0.) continue;
    float attenuation = (1. - d2 / 16.) / (.62 + dot(toLamp, toLamp));
    float scattering = (span.y - span.x) * attenuation * mistAt(sampleAt);
    sum += poolTint[i] * (lamp.w * down * scattering);
  }
  return sum * (1.45 * nightAir.x);
}
uniform vec4 pairCentre[${MAX_PAIRS}], pairForward[${MAX_PAIRS}], pairSide[${MAX_PAIRS}];
uniform float pairStop[${MAX_PAIRS}];

// Clip the view ray to a half-space of the headlamp frustum. Keep all six
// planes in car coordinates so pitching and banking move the cutoff too.
void clipBeam(inout vec2 span, float height, float slope) {
  if (slope > .00001) span.x = max(span.x, -height / slope);
  else if (slope < -.00001) span.y = min(span.y, -height / slope);
  else if (height < 0.) span.y = -1.;
}

vec3 passingBeams(vec3 ray, float metres, vec4 centre, vec4 axis, vec4 side, float stopZ) {
  // Most rays are clear of the light. Reject them before the integration.
  float along = dot(ray, axis.xyz), nose = dot(centre.xyz, axis.xyz);
  vec2 span = vec2(0., metres);
  clipBeam(span, -nose, along);
  float reach = stopZ > 0. ? stopZ : 22.;
  clipBeam(span, min(22., reach + .75) + nose, -along);
  if (span.y <= span.x) return vec3(0.);
  vec3 up = cross(axis.xyz, side.xyz);
  vec3 p = -vec3(dot(centre.xyz, side.xyz), dot(centre.xyz, up), nose);
  vec3 d = vec3(dot(ray, side.xyz), dot(ray, up), along);
  clipBeam(span, .14 + .09 * p.z - p.y, .09 * d.z - d.y);
  clipBeam(span, .14 + .24 * p.z + p.y, .24 * d.z + d.y);
  if (span.y <= span.x) return vec3(0.);
  float width = axis.w + .18 + .34 * p.z;
  clipBeam(span, width + p.x, .34 * d.z + d.x);
  clipBeam(span, width - p.x, .34 * d.z - d.x);
  if (span.y <= span.x) return vec3(0.);

  // Both bulbs share the same interval. Quadratic spacing favours the
  // bright metre just in front of the lenses, whichever way the car faces.
  float scatter = 0.;
  for (int j = 0; j < 5; ++j) {
    float t = (float(j) + .5) / 5.;
    float s = mix(span.x, span.y, along >= 0. ? t * t : 1. - t * t);
    vec3 q = p + s * d;
    float light = lowBeamPair(q, axis.w) * (1. - smoothstep(11., 22., q.z));
    light *= 1. - smoothstep(reach - .75, reach + .75, q.z);
    if (light == 0.) continue;
    scatter += t * light * mistAt(ray * s) / (1. + q.z * q.z);
  }
  float s = .5 * (span.x + span.y);
  float mist = min(.009, volumeAir.y * exp(-dot(ray, volumeUp) * s / ${MIST_HEIGHT.toFixed(1)}));
  float air = (mist + 2. * volumeAir.x * s) * exp(-s * (s * volumeAir.x + volumeAir.y));
  float phase = 1. + 1.7 * pow(max(-along, 0.), 4.);
  vec3 bulb = mix(vec3(1., .846, .546), vec3(1., .644, .195), side.w);
  return bulb * (46. * centre.w * phase * air * scatter * (.4 * (span.y - span.x)));
}

// Low, cool light reflected into the mist from the night sky. Follow the
// moving lattice in world space and integrate only to the visible surface.
float groundMist(vec3 ray, float metres) {
  if (nightAir.x <= 0. || volumeBudget) return 0.;
  float rise = dot(ray, roadUp);
  float reach = min(metres, 52.);
  if (min(nightAir.y, nightAir.y + reach * rise) > 5.) return 0.;
  float stepSize = reach / 7., amount = 0.;
  for (int i = 0; i < 7; ++i) {
    float s = stepSize * (float(i) + .5);
    if (s <= 3.) continue;
    float h = nightAir.y + rise * s;
    float fog = mistAt(ray * s);
    float layer = 1. - smoothstep(.35, 2.8 + (fog - 1.) * 2., abs(h - .55));
    amount += layer * smoothstep(3., 13., s) * (.09 + smoothstep(.88, 1.35, fog));
  }
  return nightAir.x * stepSize * amount;
}
`;

import * as THREE from 'three';
import type { TailStreaks } from '../tail-streaks';
import type { RealFrame } from './frame';
import { createNightAir, NIGHT_AIR_GLSL } from './night-air';
import { beamReach, lowBeamFrame } from './wet-lights';
import { MIST_HEIGHT, MIST_LATTICE_GLSL, RealFog, worldToMist } from './light-fog';

export interface VolumeLights {
  keyLight: THREE.DirectionalLight;
  headlights: readonly THREE.SpotLight[];
  mounts?: Pick<TailStreaks, 'mountsOf'>;
}

/** Ease the transition at the bottom of the automatic quality ladder.
 * A camera cut or replay seek starts at the new view's full target. */
export function volumeFade(previous: number, scale: number, elapsed: number, reset: boolean) {
  return fadeTo(previous, scale >= .7, elapsed, reset);
}

function fadeTo(previous: number, on: boolean, elapsed: number, reset: boolean) {
  const target = on ? 1 : 0;
  if (reset || !(elapsed >= 0 && elapsed < .2)) return target;
  return THREE.MathUtils.clamp(target, previous - 4 * elapsed, previous + 4 * elapsed);
}

// Gather all the sources in scene-linear RGB while tracing. The resolve then
// needs just one RGBA sample per tap, including the depth that stopped the ray.
export function createVolumetricLight() {
  // WebGL validates a shadow sampler even when its branch is disabled. Three's
  // null fallback may not have comparison storage before a first shadow draw.
  const emptyShadow = new THREE.DepthTexture(1, 1);
  emptyShadow.compareFunction = THREE.LessEqualCompare;
  emptyShadow.needsUpdate = true;
  const night = createNightAir();
  const centre = new THREE.Vector3(), side = new THREE.Vector3(), gap = new THREE.Vector3();
  let detail = 1, lastTime = NaN;
  const trace = {
    ...night.uniforms,
    sunColour: { value: new THREE.Color() },
    beamColour: { value: new THREE.Color() },
    volumeShadow: { value: emptyShadow },
    mistLattice: { value: null as THREE.Data3DTexture | null },
    viewToMist: { value: new THREE.Matrix4() },
    mistDetail: { value: false },
    volumeBudget: { value: false },
    viewToShadow: { value: new THREE.Matrix4() },
    volumeSun: { value: new THREE.Vector3() },
    volumeUp: { value: new THREE.Vector3() },
    volumeAir: { value: new THREE.Vector4() },
    beamLeft: { value: new THREE.Vector3() },
    beamRight: { value: new THREE.Vector3() },
    beamAxis: { value: new THREE.Vector3() },
    beamUp: { value: new THREE.Vector3() },
    beamShape: { value: new THREE.Vector3() },
    beamStop: { value: 0 },
  };
  const compose = {
    volumeOn: { value: false },
    volumeBudget: trace.volumeBudget,
  };

  // Called after the cached scenery and moving casters have been merged into the key's map.
  function update(lights: VolumeLights | undefined, camera: THREE.Camera, fog: THREE.Scene['fog'], strength: number,
    time = 0, budget = false, frame?: RealFrame) {
    // Fade the rival lights and ground bank independently when the governor
    // drops to its cheaper integration. Keep the player lamps continuous.
    detail = fadeTo(detail, !budget, (frame?.time ?? NaN) - lastTime, frame?.reset ?? true);
    lastTime = frame?.time ?? NaN;
    night.reset();
    compose.volumeOn.value = false;
    trace.volumeAir.value.set(0, 0, 0, 0);
    const depth = lights?.keyLight.shadow.map?.depthTexture;
    trace.volumeShadow.value = depth?.compareFunction === THREE.LessEqualCompare ? depth : emptyShadow;
    if (!lights || strength <= 0 || !(fog instanceof RealFog) || !(fog.haze || fog.mist)) return;
    const { keyLight: key, headlights } = lights;
    const view = camera.matrixWorldInverse;
    const gain = strength / (4 * Math.PI);
    trace.volumeBudget.value = detail === 0;
    trace.mistLattice.value = fog.lattice;
    trace.mistDetail.value = !!fog.lattice && fog.mist > 0 && detail > 0;
    if (trace.mistDetail.value) {
      worldToMist(trace.viewToMist.value, time, fog.wind).multiply(camera.matrixWorld);
    }
    if (frame) night.update(frame, lights.mounts, view, fog, strength * detail);
    trace.volumeUp.value.set(0, 1, 0).transformDirection(view);
    const sun = key.visible && key.castShadow && key.intensity > 0 && trace.volumeShadow.value !== emptyShadow;
    if (sun) {
      trace.viewToShadow.value.multiplyMatrices(key.shadow.matrix, camera.matrixWorld);
      trace.volumeSun.value.subVectors(key.position, key.target.position).transformDirection(view);
      trace.sunColour.value.copy(key.color).multiplyScalar(key.intensity * gain);
    }
    const [left, right] = headlights;
    // Both lamps have the same bulb, throw and aim. The tiny daytime running light is imperceptible.
    const axis = trace.beamAxis.value;
    const beams = left && right && left.visible && right.visible && left.intensity > 1 && left.distance > 0
      && lowBeamFrame(left, right, centre, axis, side, gap) > .01;
    if (beams) {
      trace.beamLeft.value.copy(left.position).applyMatrix4(view);
      trace.beamRight.value.copy(right.position).applyMatrix4(view);
      trace.beamStop.value = frame ? beamReach(frame, frame.playerSlot, left.distance, centre, axis, side, gap) : left.distance;
      trace.beamUp.value.crossVectors(axis, side).normalize().transformDirection(view);
      axis.transformDirection(view);
      trace.beamShape.value.set(Math.cos(left.angle), Math.cos(left.angle * (1 - left.penumbra)), left.distance);
      // Backscatter toward the chase camera is weaker than isotropic scattering.
      trace.beamColour.value.copy(left.color).multiplyScalar(left.intensity * gain * .28);
    }
    trace.volumeAir.value.set(fog.haze ** 2, -fog.far, sun ? 1 : 0, beams ? 1 : 0);
    compose.volumeOn.value = sun || !!beams || trace.nightAir.value.x > 0 || trace.pairCount.value > 0;
  }
  return { trace, compose, update, dispose: () => emptyShadow.dispose() };
}

/** View-space ray integration, bounded by opaque depth and the local shadow box.
 * Surface fog already accounts for extinction and skylight. Only add direct in-scattering. */
export const VOLUME_TRACE_GLSL = /* glsl */ `
uniform highp sampler2DShadow volumeShadow;
${MIST_LATTICE_GLSL}
uniform bool mistDetail, volumeBudget;
uniform mat4 viewToMist;
uniform mat4 viewToShadow;
uniform vec3 volumeSun, volumeUp;
uniform vec4 volumeAir; // haze squared, mist at the camera, key on, beams on
uniform vec3 beamLeft, beamRight, beamAxis, beamUp, beamShape;
uniform float beamStop;

// Reuse the sky's repeating, trilinearly filtered 3D lattice. A mean
// multiplier of one keeps each course's authored mist density.
float mistAt(vec3 point) {
  if (!mistDetail) return 1.;
  return mistDensity((viewToMist * vec4(point, 1.)).xyz);
}

${NIGHT_AIR_GLSL}

float sunShafts(vec3 ray, float distanceToSurface) {
  // Phase of the direct light in the mist (Henyey-Greenstein, g = .55).
  float d = max(1.3025 - 1.1 * dot(ray, volumeSun), .2025);
  float phase = .6975 / (d * sqrt(d));
  int steps = volumeBudget ? 10 : 20;
  float stride = min(distanceToSurface, 52.) / float(steps);
  // Stable interleaved samples break up slices without a temporal trail on moving cars.
  float offset = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  vec3 stepUv = mat3(viewToShadow) * ray * stride;
  vec3 p = viewToShadow[3].xyz + stepUv * offset;
  vec3 outward = sign(stepUv);
  float rise = dot(volumeUp, ray) * stride / ${MIST_HEIGHT.toFixed(1)};
  // Only jitter the shadow test. Integrate the density at the middle of
  // each segment, keeping even a steep, unobstructed view free of grain.
  float mist = volumeAir.y * exp(-rise * .5), falloff = exp(-rise);
  float scatter = 0., through = 1.;
  for (int i = 0; i < steps; ++i) {
    vec3 edge = abs(p - .5);
    float inside = 1. - smoothstep(.40, .5, max(edge.x, max(edge.y, edge.z)));
    // The shadow ray is linear. Once outside a face and moving away
    // from that face every remaining sample has zero weight.
    if (any(greaterThanEqual((p - .5) * outward, vec3(.5)))) break;
    float lit = textureLod(volumeShadow, p, 0.) * inside;
    // Differentiate the scene's exp2 haze and exponential height mist along the ray.
    float s = stride * (float(i) + .5);
    float density = min(mist, .009) * mistAt(ray * s) + 2. * volumeAir.x * s;
    float tau = density * stride;
    float amount = through * tau / (1. + .5 * tau);
    scatter += lit * amount;
    through -= amount;
    p += stepUv;
    mist *= falloff;
  }
  return phase * scatter;
}

float lowBeam(vec3 p, float halfWidth, float reach) {
  // The droplets and the air between them see the same reflector. A small
  // amount of light escapes around its edge within the physical spot.
  vec2 offset = vec2(abs(p.x) - halfWidth, p.y + .036 * p.z);
  float r2 = dot(offset, offset) + p.z * p.z;
  float alignment = p.z * inversesqrt(max(.001, r2));
  float spill = smoothstep(beamShape.x, max(beamShape.y, beamShape.x + .0001), alignment);
  float cutoff = 1. - smoothstep(.045 + .04 * p.z, .12 + .135 * p.z, p.y);
  float fade = (1. - smoothstep(.5 * beamShape.z, beamShape.z, p.z))
             * (1. - smoothstep(reach - .75, reach + .75, p.z));
  // Close to the inverse square: the glare gathers round the lamps instead
  // of filling the whole beam, and a camera inside it, with even fog.
  return (1.32 * lowBeamPair(p, halfWidth) + .12 * spill) * cutoff * fade / (.95 + r2);
}

float headlightMist(vec3 ray, float distanceToSurface) {
  // Clip to the slab between the lenses and the end of their throw. The
  // opening camera faces back into the lights, the chase camera looks out.
  float along = dot(ray, beamAxis);
  vec3 centre = .5 * (beamLeft + beamRight);
  float nearest = dot(ray, centre);
  float reach = beamStop > 0. ? beamStop : beamShape.z;
  float start = max(0., nearest - beamShape.z - 1.);
  float end = min(distanceToSurface, nearest + beamShape.z + 1.);
  if (abs(along) > .001) {
    float lens = dot(centre, beamAxis) / along;
    float limit = lens + min(beamShape.z, reach + .75) / along;
    start = max(start, min(lens, limit));
    end = min(end, max(lens, limit));
  }
  // Reject the sky and clip the remaining interval above the low beams.
  vec3 top = beamUp - beamAxis * .135;
  float height = dot(centre, top) + .12, slope = dot(ray, top);
  if (slope > .00001) end = min(end, height / slope);
  else if (slope < -.00001) start = max(start, height / slope);
  else if (height < 0.) return 0.;
  if (end <= start) return 0.;
  float halfWidth = .5 * length(beamRight - beamLeft);
  vec3 side = cross(beamUp, beamAxis);
  vec3 origin = -vec3(dot(centre, side), dot(centre, beamUp), dot(centre, beamAxis));
  vec3 direction = vec3(dot(ray, side), dot(ray, beamUp), along);
  // Quadratic spacing concentrates samples near the bulbs.
  float light = 0.;
  float rise = dot(ray, volumeUp) / ${MIST_HEIGHT.toFixed(1)};
  int steps = volumeBudget ? 6 : 10;
  for (int i = 0; i < steps; ++i) {
    float t = (float(i) + .5) / float(steps);
    float s = mix(start, end, along >= 0. ? t * t : 1. - t * t);
    // Outside both beam lobes neither extinction nor a 3D mist sample
    // contributes to this integral. Keep the original sample positions.
    float beam = lowBeam(origin + s * direction, halfWidth, reach);
    if (beam == 0.) continue;
    vec3 point = ray * s;
    float scaledRise = max(-3., s * rise);
    float falloff = exp(-scaledRise);
    float path = abs(scaledRise) > .001 ? (1. - falloff) / scaledRise : 1. - .5 * scaledRise;
    float through = exp(-s * (s * volumeAir.x + volumeAir.y * path));
    float density = min(.009, volumeAir.y * falloff) * mistAt(point) + 2. * volumeAir.x * min(s, beamShape.z);
    light += t * through * density * beam;
  }
  // Forward scattering brightens the beam when the car approaches us. A lens
  // facing the lamps is stopped down, which holds the veil to about twice
  // the rear view's: the street behind the car stays dark and readable.
  float forward = max(-along, 0.);
  return light * (2. * (end - start) / float(steps)) * (1. + .95 * forward * forward * forward);
}

vec2 litAir(vec3 viewPosition) {
  float metres = length(viewPosition);
  vec3 ray = viewPosition / max(metres, .001);
  vec2 light = vec2(0.);
  if (volumeAir.z > .5) light.x = sunShafts(ray, metres);
  if (volumeAir.w > .5) light.y = headlightMist(ray, metres);
  return light;
}

uniform vec3 sunColour, beamColour;
vec3 scatteredLight(vec3 viewPosition) {
  vec2 light = litAir(viewPosition);
  vec3 rgb = sunColour * light.x + beamColour * light.y * max(1., nightAir.z);
  if (nightAir.x > 0. || pairCount > 0) {
    float metres = length(viewPosition);
    vec3 ray = viewPosition / max(metres, .001);
    rgb += vec3(.122, .262, .486) * groundMist(ray, metres);
    if (poolCount > 0) rgb += lampMist(ray, metres);
    for (int i = 0; i < pairCount; ++i)
      rgb += passingBeams(ray, metres, pairCentre[i], pairForward[i], pairSide[i], pairStop[i]);
  }
  return rgb;
}
`;

export const VOLUME_COMPOSE_GLSL = /* glsl */ `
uniform bool volumeOn, volumeBudget;
uniform sampler2D volumeMap;

// A quadratic B-spline mixes the interleaved shadow samples at every
// subpixel phase, including directly over a trace texel. Keep foreground
// edges sharp with the trace's joint car/world depth, not AO's world depth.
vec3 airWeights(float x) {
  return vec3(.5 * (.5 - x) * (.5 - x), .75 - x * x, .5 * (.5 + x) * (.5 + x));
}
vec3 volumeRadiance(vec2 at, float surfaceZ) {
  vec2 centre = floor(at + (volumeBudget ? 0. : .5));
  vec2 f = at - centre;
  vec3 wx = volumeBudget ? vec3(1. - f.x, f.x, 0.) : airWeights(f.x);
  vec3 wy = volumeBudget ? vec3(1. - f.y, f.y, 0.) : airWeights(f.y);
  int taps = volumeBudget ? 2 : 3;
  ivec2 origin = ivec2(centre) - (taps - 2);
  vec3 light = vec3(0.);
  float weights = 0.;
  float z = min(surfaceZ, 52.);
  for (int y = 0; y < taps; ++y) for (int x = 0; x < taps; ++x) {
    ivec2 tap = clamp(origin + ivec2(x, y), ivec2(0), ivec2(traceSize) - 1);
    vec4 air = texelFetch(volumeMap, tap, 0);
    float delta = abs(min(air.a, 52.) - z);
    float weight = wx[x] * wy[y] * (1. - smoothstep(.3, .6 + .16 * z, delta));
    light += air.rgb * weight;
    weights += weight;
  }
  return light / max(weights, .001);
}
`;

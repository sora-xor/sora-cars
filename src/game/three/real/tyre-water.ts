import * as THREE from 'three';
import { WET_TAIL_PAIR_GLSL, type createWetLights } from './wet-lights';

const { clamp, smoothstep, lerp } = THREE.MathUtils;
const CARS = 4, STATIONS = 8, LIFE = .72, REACH = 15;
type Car = { p: number; lateral: number; speed: number; yaw: number; slip: number; braking: boolean; steer: number; retired?: boolean };
type Load = Readonly<{ brake: number; turn: number; hard?: number }>;
type RoadPose = { x: number; y: number; z: number; heading: number };
type Sample = {
  time: number; p: number; centre: number; half: number; pressure: number; turn: number;
  front: THREE.Vector4; lead: number; stagger: number; steer: number;
};
const stock = [[-.7, 0, -1.13], [.7, 0, -1.13]];
const vectors = (length = CARS) => ({ value: Array.from({ length }, () => new THREE.Vector4()) });

function gap(distance: number, loop: number) {
  return loop > 0 ? distance - Math.round(distance / loop) * loop : distance;
}

/** The road ribbon already carries signed lateral distance and progress.
 * Remember where the rubber passed in those coordinates. Even the two
 * decks at a crossing have different progress, and the trail stays put
 * when the car changes heading. One history per race world. */
export class TyreWater {
  private readonly profile = {
    tyreWaterCount: { value: 0 },
    tyreWaterBounds: vectors(), tyreWaterPath: vectors(CARS * STATIONS),
    tyreWaterAge: vectors(CARS * STATIONS / 4),
    tyreFrontBounds: vectors(), tyreFrontContact: vectors(), tyreFrontTrail: vectors(),
  };
  // The road has ribbon coordinates. The lamp pass needs the same
  // cross-sections in world space to find the water under a reflected ray.
  readonly streakUniforms = { ...this.profile, tyreWaterDeck: vectors(CARS * STATIONS), tyreFrontDeck: vectors() };
  readonly uniforms = {
    ...this.profile, tyreWaterLoop: { value: 0 },
    tyreWaterCentre: vectors(), tyreWaterAxis: vectors(), tyreWaterSide: vectors(),
  };
  private readonly trails: Sample[][] = [];
  private readonly order: number[] = [];
  private readonly distance: number[] = [];
  private readonly source: (THREE.Object3D | undefined)[] = [];

  reset() {
    for (const trail of this.trails) trail.length = 0;
    this.source.length = 0;
    this.uniforms.tyreWaterCount.value = 0;
  }

  update(cars: readonly Car[], models: readonly { group: THREE.Object3D }[], effects: { waterLoad(i: number): Load | undefined },
    player: number, time: number, loop: number, enabled: boolean, poseAt?: (p: number) => RoadPose) {
    if (!enabled || !Number.isFinite(time)) { this.reset(); return; }
    const u = this.uniforms;
    u.tyreWaterLoop.value = loop;
    this.order.length = 0;
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i]!, trail = this.trails[i] ??= [];
      const d = Math.abs(gap(car.p - cars[player]!.p, loop));
      if (car.retired || d > 46) { trail.length = 0; continue; }

      const data = models[i]?.group.userData;
      const contacts = data?.rearTyreContacts as number[][] | undefined;
      const wheels = data?.tyreContacts as number[][] | undefined;
      const rear = contacts?.length === 2 ? contacts : undefined;
      const a = rear?.[0] ?? wheels?.[2] ?? stock[0]!, b = rear?.[1] ?? wheels?.[3] ?? stock[1]!;
      const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw);
      const x = (a[0]! + b[0]!) * .5, z = (a[2]! + b[2]!) * .5;
      const centre = car.lateral + cos * x + sin * z;
      const half = .5 * Math.abs(cos * (b[0]! - a[0]!) + sin * (b[2]! - a[2]!));
      const p = car.p + cos * z - sin * x;
      const prev = trail.at(-1);
      if (prev) {
        const dt = time - prev.time, step = gap(p - prev.p, loop);
        // Don't draw a chord across a replay seek or a respawn. An ordinary
        // paused frame reuses the same samples, including their ages.
        if (dt < 0 || dt >= .2 || step < -.01 || step > 1 + 110 * dt ||
          Math.abs(centre - prev.centre) > .5 + 40 * dt ||
          (dt === 0 && (step !== 0 || centre !== prev.centre))) trail.length = 0;
      }
      if (!trail.length || prev?.time !== time) {
        const load = effects.waterLoad(i);
        const brake = load?.brake ?? Number(car.braking);
        const hard = load?.hard ?? 0;
        const turn = load?.turn ?? clamp(car.steer * 4, -1, 1);
        const slide = smoothstep(Math.abs(car.slip), .028, .21);
        // Hard deceleration squeezes a wider sheet from under the
        // loaded shoulder. Keep that impulse at its point of release.
        const pressure = smoothstep(car.speed, 4, 19) * (.48 + .23 * smoothstep(car.speed, 13, 46)
          + .15 * brake + .24 * hard + .19 * slide);
        // Keep one sample beyond the visible tail for interpolation.
        const recycle = trail.length >= 128 || (trail.length > 1 && time - trail[1]!.time > LIFE);
        const sample = recycle ? trail.shift()! : {
          time, p, centre, half, pressure, turn, front: new THREE.Vector4(), lead: 0, stagger: 0, steer: 0,
        };
        sample.time = time; sample.p = p; sample.half = half; sample.centre = centre;
        sample.pressure = pressure; sample.turn = turn;
        sample.lead = 0;
        if (wheels?.length === 4) {
          // Project both contacts. In a slide one front tyre meets the
          // water ahead of the other, whichever order the model uses.
          const l = wheels[0]!, r = wheels[1]!;
          const fx = (l[0]! + r[0]!) * .5, fz = (l[2]! + r[2]!) * .5;
          const dx = (r[0]! - l[0]!) * .5, dz = (r[2]! - l[2]!) * .5;
          const side = cos * dx + sin * dz;
          sample.lead = cos * (fz - z) - sin * (fx - x);
          sample.stagger = Math.sign(side) * (cos * dz - sin * dx);
          sample.steer = Math.tan(clamp(car.yaw + clamp(car.steer, -.52, .52), -1.1, 1.1));
          sample.front.set(car.lateral + cos * fx + sin * fz, Math.abs(side),
            pressure * (1 + .19 * brake + .12 * hard), turn);
        }
        trail.push(sample);
      }
      if (trail.length < 2 || d >= 36 || half < .25) continue;
      this.distance[i] = d;
      this.order.push(i);
    }
    this.trails.length = cars.length;
    this.order.sort((a, b) => this.distance[a]! - this.distance[b]!);
    let count = 0;
    for (const i of this.order) {
      if (count === CARS) break;
      const trail = this.trails[i]!, last = trail.length - 1, head = trail[last]!;
      const span = Math.min(REACH, gap(head.p - trail[0]!.p, loop));
      if (span < .25) continue;
      // Uniformly spaced stations cost two reads per fragment regardless
      // of frame rate. Keep the pressure at passage, even after release.
      let k = last, peak = 0;
      for (let j = 0; j < STATIONS; j++) {
        const distance = j * span / (STATIONS - 1);
        while (k > 1 && gap(head.p - trail[k - 1]!.p, loop) < distance) k--;
        const newer = trail[k]!, older = trail[k - 1]!;
        const t = clamp((distance - gap(head.p - newer.p, loop)) / Math.max(.001, gap(newer.p - older.p, loop)), 0, 1);
        const age = time - lerp(newer.time, older.time, t);
        const strength = lerp(newer.pressure, older.pressure, t) * (1 - smoothstep(age, .09, LIFE));
        const station = count * STATIONS + j;
        u.tyreWaterPath.value[station]!.set(lerp(newer.centre, older.centre, t),
          lerp(newer.half, older.half, t), strength, lerp(newer.turn, older.turn, t));
        // Distance divided by current speed over-ages the old waves
        // when braking. Retain the actual time of passage instead.
        u.tyreWaterAge.value[station >> 2]!.setComponent(station & 3, age);
        const p = head.p - distance;
        const deck = this.streakUniforms.tyreWaterDeck.value[station]!;
        if (poseAt) {
          const pose = poseAt(p);
          deck.set(pose.x, pose.y, pose.z, pose.heading);
        } else deck.set(0, 0, p, 0);
        peak = Math.max(peak, strength);
      }
      if (peak <= .001) continue;
      this.frontSection(trail, count, span, loop, poseAt);
      const fade = 1 - smoothstep(this.distance[i]!, 20, 36);
      this.source[count] = models[i]?.group;
      u.tyreWaterBounds.value[count++]!.set(head.p, span, (STATIONS - 1) / span, fade);
    }
    u.tyreWaterCount.value = count;
    this.source.length = count;
  }

  /** Only the short strip between the axles belongs to the fronts.
   * Sample its far end from the history, so a steering correction
   * rotates the contact patch without dragging the whole strip. */
  private frontSection(trail: Sample[], i: number, span: number, loop: number, poseAt?: (p: number) => RoadPose) {
    const u = this.streakUniforms, bounds = u.tyreFrontBounds.value[i]!;
    let k = trail.length - 1;
    const head = trail[k]!, lead = head.lead;
    bounds.set(0, 0, 0, 0);
    if (lead < .5 + Math.abs(head.stagger) || head.front.y < .25) return;
    const p = head.p + lead, distance = Math.min(span, lead);
    while (k > 1 && gap(p - trail[k - 1]!.p - trail[k - 1]!.lead, loop) < distance) k--;
    const a = trail[k]!, b = trail[k - 1]!;
    if (a.lead <= 0 || b.lead <= 0) return;
    const step = gap(a.p + a.lead - b.p - b.lead, loop);
    const t = clamp((distance - gap(p - a.p - a.lead, loop)) / Math.max(.001, step), 0, 1);
    const age = head.time - lerp(a.time, b.time, t);
    u.tyreFrontContact.value[i]!.copy(head.front);
    const end = u.tyreFrontTrail.value[i]!.lerpVectors(a.front, b.front, t);
    end.z *= 1 - smoothstep(age, .09, LIFE);
    bounds.set(lead, head.stagger, head.steer, age);
    const deck = u.tyreFrontDeck.value[i]!;
    if (poseAt) {
      const pose = poseAt(p);
      deck.set(pose.x, pose.y, pose.z, pose.heading);
    } else deck.set(0, 0, p, 0);
  }

  /** The spray response lags a brake press. Illumination of that water
   * follows the actual lamp immediately, even after an overtake or cut. */
  light(lights: ReturnType<typeof createWetLights>, gain: number) {
    const u = this.uniforms, wet = lights.uniforms;
    for (let i = 0; i < u.tyreWaterCount.value; i++) {
      const car = this.source[i], tail = car && gain > 0 ? lights.tailIndex(car) : -1;
      const axis = u.tyreWaterAxis.value[i]!;
      axis.w = 0;
      if (tail < 0) continue;
      u.tyreWaterCentre.value[i]!.copy(wet.wetTailCentre.value[tail]!);
      u.tyreWaterSide.value[i]!.copy(wet.wetTailSide.value[tail]!);
      axis.copy(wet.wetTailAxis.value[tail]!);
      axis.w *= gain;
    }
  }
}

/** Shared by the opaque road and the late reflections. Road units are
 * metres across the ribbon and metres forward from the start line. */
const TYRE_PROFILE_GLSL = /* glsl */ `
uniform int tyreWaterCount;
uniform vec4 tyreWaterBounds[${CARS}], tyreWaterPath[${CARS * STATIONS}];
uniform vec4 tyreWaterAge[${CARS * STATIONS / 4}];
uniform vec4 tyreFrontBounds[${CARS}], tyreFrontContact[${CARS}], tyreFrontTrail[${CARS}];

float tyreAge(int station) {
  return tyreWaterAge[station / 4][station % 4];
}

// The same smooth ridge seen from both faces. Its height derivative
// is signed so one shoulder turns toward a lamp and the other away.
vec2 tyreWave(float distance, float width) {
  float t = min(abs(distance) / width, 1.);
  return vec2(1. - t*t*(3. - 2.*t), -6. * sign(distance) * t * (1. - t) / width);
}

// Return the strip cleared of water, its crest, the aerated shoulder
// and the density of the low fan. Gradient is in road coordinates.
vec4 tyreSection(int i, vec4 bounds, float behind, float lateral, vec2 dx, vec2 dy,
                 vec2 sweep, vec2 grains, out vec2 gradient) {
  gradient = vec2(0.);
  vec4 axle;
  float age, ageSlope, side, offset, lean, envelope;
  float bow = 0.;
  if (behind < 0.) {
    vec4 shape = tyreFrontBounds[i];
    if (shape.x <= 0. || -behind > shape.x + abs(shape.y) + .38) return vec4(0.);
    vec4 a = tyreFrontContact[i], b = tyreFrontTrail[i];
    side = lateral < a.x ? -1. : 1.;
    float lead = shape.x + side * shape.y;
    float run = lead + behind;
    float span = min(bounds.y, lead);
    float t = clamp(run / span, 0., 1.);
    axle = mix(a, b, t);
    age = shape.w * t;
    ageSlope = shape.w / span;
    envelope = 1. - smoothstep(.72, 1., t);

    // The tread steers the leading ridge. Behind the patch the ridge
    // follows the measured path, even during countersteering.
    float free = smoothstep(.08, .46, run);
    float x = lateral - a.x - side * a.y;
    lean = mix(-shape.z, (b.x - a.x + side * (b.y - a.y)) / span, free);
    offset = x - run * lean;
    bow = max(0., x * shape.z - run) * inversesqrt(1. + shape.z * shape.z) * 1.18;
  } else {
    float row = behind * bounds.z;
    int k = min(int(row), ${STATIONS - 2});
    int first = i * ${STATIONS} + k;
    float t = row - float(k);
    vec4 a = tyreWaterPath[first], b = tyreWaterPath[first + 1];
    axle = mix(a, b, t);
    side = lateral < axle.x ? -1. : 1.;
    offset = lateral - axle.x - side * axle.y;
    lean = (b.x - a.x + side * (b.y - a.y)) * bounds.z;
    age = mix(tyreAge(first), tyreAge(first + 1), t);
    ageSlope = (tyreAge(first + 1) - tyreAge(first)) * bounds.z;
    envelope = smoothstep(0., .19, behind) * (1. - smoothstep(.72, 1., behind / bounds.y));
  }
  if (abs(offset) > .62 || axle.z <= .001) return vec4(0.);

  // A tracking pan resolves both shoulders. Only motion across the
  // track widens their footprint, including when the rear steps out.
  vec2 across = normalize(vec2(1., lean));
  float signedR = offset * across.x + (.036 + .075 * age) * (grains.x - .5);
  float r = abs(signedR);
  vec2 outward = sign(signedR) * across;
  if (bow > 0.) {
    // Close the two shoulders into an elliptical bow in front of the
    // tread. Its normal and exposure footprint turn around the nose.
    r = length(vec2(signedR, bow));
    outward = (signedR * across + 1.18 * bow * vec2(-across.y, across.x)) / max(r, .001);
    across = outward;
  }
  float blur = .5 * (abs(dot(dx, across)) + abs(dot(dy, across)) + abs(dot(sweep, across)));
  float pressure = axle.z * (1. - side * .33 * axle.w);
  float width = .092 + .028 * pressure;
  float edge = .029 + min(blur, .16) + .017 * age;
  float cleared = 1. - smoothstep(width - edge, width + edge, r);
  float speed = .26 + .21 * pressure;
  float rim = width + .046 + speed * age + .044 * (grains.y - .5);
  float band = .032 + edge + .084 * age;
  vec2 front = tyreWave(r - rim, band);
  float foam = smoothstep(.045, rim, r) * (1. - smoothstep(rim, rim + 1.6 * band, r));
  float weight = pressure * bounds.w * envelope * (1. - smoothstep(.46, .62, abs(offset)))
    * (1. - smoothstep(.07, .24, blur));
  float broken = .58 + .69 * grains.y;

  // A short depression follows the outgoing wave. Include the small
  // longitudinal tilt from its propagation since contact, so a straight
  // tyre path also bends a light seen directly from behind the car.
  float trailing = min(.091, .041 + speed * age);
  vec2 trough = tyreWave(r - rim + trailing, band * .86);
  float height = .0021 * weight * broken / (1. + 3.6 * age + 12. * blur);
  outward.y += ageSlope * speed;
  gradient = height * (front.y - .39 * trough.y) * outward;

  float mist = 0.;
  if (behind > .65) {
    float distanceToFan = (r - rim) / (.105 + .072 * behind);
    mist = exp2(-1.45 * distanceToFan * distanceToFan) * smoothstep(.65, 1.68, behind)
      * (1. - smoothstep(3.4, 7., behind)) * (.4 + .6 * foam) * broken;
  }
  return weight * vec4(cleared, front.x * broken, foam * (.42 + grains.x)
    * (1. - smoothstep(.06, .49, age)), mist);
}
`;

export const TYRE_WATER_GLSL = /* glsl */ `
${WET_TAIL_PAIR_GLSL}
${TYRE_PROFILE_GLSL}
uniform float tyreWaterLoop;
uniform vec4 tyreWaterCentre[${CARS}], tyreWaterAxis[${CARS}], tyreWaterSide[${CARS}];

vec4 tyreWater(vec2 road, vec2 dx, vec2 dy, vec2 sweep, vec2 grains, vec3 world, vec3 reflected, out vec2 slope) {
  vec3 water = vec3(0.);
  float light = 0.;
  slope = vec2(0.);
  for (int i = 0; i < tyreWaterCount; i++) {
    vec4 bounds = tyreWaterBounds[i];
    float behind = bounds.x - road.y;
    if (tyreWaterLoop > 0.) behind -= tyreWaterLoop * floor(behind / tyreWaterLoop + .5);
    if (behind >= bounds.y) continue;
    vec2 gradient;
    vec4 section = tyreSection(i, bounds, behind, road.x, dx, dy, sweep, grains, gradient);
    slope += gradient;
    water = max(water, section.xyz);
    // The spray is drawn after screen reflections. Trace back from this
    // water facet into the low, spreading sheet just above the road.
    if (section.w > 0. && tyreWaterAxis[i].w > 0.) {
      vec4 lamp = tyreWaterCentre[i];
      vec3 hit = world + reflected * min(.51 * behind, (.06 + .032 * behind) / max(.08, reflected.y));
      light += section.w * wetTailPair(hit - lamp.xyz, reflected, lamp.w, tyreWaterAxis[i], tyreWaterSide[i]);
    }
  }
  return vec4(min(water, vec3(1.)), light);
}
`;

/** A reflection can cross the path of another car. Project the pixel
 * onto the road at that track, independent of which lamp emitted it. */
export const TYRE_REFLECTION_GLSL = /* glsl */ `
${TYRE_PROFILE_GLSL}
uniform vec4 tyreWaterDeck[${CARS * STATIONS}], tyreFrontDeck[${CARS}];

vec2 tyreRight(float heading) { return vec2(cos(heading), -sin(heading)); }

vec3 tyreReflection(vec3 world, vec2 dx, vec2 dy, float foot) {
  vec3 result = vec3(0.);
  vec2 sweep = soraWetSweep();
  for (int i = 0; i < tyreWaterCount; i++) {
    vec4 bounds = tyreWaterBounds[i];
    int base = i * ${STATIONS};
    vec4 head = tyreWaterDeck[base];
    vec2 toHead = head.xz - world.xz;
    if (dot(toHead,toHead) > bounds.y * bounds.y + 196.) continue;
    // The first projection locates the segment. Measure again between
    // its cross-sections so the band follows the bend under the lamp.
    float estimate = dot(toHead, vec2(sin(head.w), cos(head.w)));
    int k = int(clamp(estimate * bounds.z, 0., ${STATIONS - 2}.));
    vec4 a = tyreWaterDeck[base+k], b = tyreWaterDeck[base+k+1];
    if (estimate < 0.) {
      if (tyreFrontBounds[i].x <= 0.) continue;
      a = tyreFrontDeck[i]; b = head;
    }
    vec2 ra = tyreRight(a.w), rb = tyreRight(b.w);
    float da = dot(a.xz - world.xz, vec2(-ra.y, ra.x));
    float db = dot(world.xz - b.xz, vec2(-rb.y, rb.x));
    float t = da / max(da + db, .001);
    float behind = estimate < 0. ? (t - 1.) * tyreFrontBounds[i].x : (float(k) + t) / bounds.z;
    if (behind >= bounds.y || abs(world.y - mix(a.y,b.y,t)) > .46) continue;
    if (behind < 0. && -behind > tyreFrontBounds[i].x + abs(tyreFrontBounds[i].y) + .38) continue;
    vec2 right = normalize(mix(ra, rb, t));
    mat2 frame = mat2(right, vec2(-right.y, right.x));
    float lateral = dot(world.xz - mix(a.xz,b.xz,t), right);
    float centre = behind < 0. ? mix(tyreFrontContact[i].x, tyreFrontTrail[i].x,t)
      : mix(tyreWaterPath[base+k].x, tyreWaterPath[base+k+1].x,t);
    if (abs(lateral - centre) > 1.72) continue;
    vec2 road = vec2(lateral, bounds.x - behind);
    vec2 coarse = soraRGNoiseTex(road / vec2(.29, .23) + 1.3, foot / .23).xw;
    float fine = .46 * (1. - smoothstep(.026, .19, max(foot, length(sweep))));
    vec2 grains = mix(coarse, soraRGNoiseTex(road / vec2(.094, .072) + 4.7, foot / .072).xw, fine);
    vec2 gradient;
    vec4 section = tyreSection(i, bounds, behind, lateral, dx * frame, dy * frame, sweep * frame, grains, gradient);
    result.xy += frame * gradient;
    result.z = max(result.z, section.z);
  }
  return result;
}
`;

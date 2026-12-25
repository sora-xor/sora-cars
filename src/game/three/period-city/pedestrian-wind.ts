import { MathUtils } from 'three';
import { poseAt, type PeriodCityCourse } from './layout';

export interface PassingCar {
  readonly p: number;
  readonly lateral: number;
  readonly yaw: number;
  readonly speed: number;
  readonly retired?: boolean;
}

type Wake = { x: number; y: number; z: number; dx: number; dz: number; speed: number; strength: number };

const { smoothstep } = MathUtils;

// The nose pushes air outwards, then the trailing low pressure draws it
// back. Solve the impulse response of each damped mode at the instant of
// the shot. This also works when a walker streams in partway through a pass.
function response(t: number, frequency: number, decay: number) {
  return t <= 0 ? 0 : Math.sin(frequency * t) * Math.exp(-decay * t);
}

// Pose bits 0–15 belong to the wardrobe, lamp bank and mesh replacements.
// The next seven identify a shared wind sample on every batch for one person.
export const WIND_BIT = 65536;
export const WALKER_SLOTS = 96;

export class PedestrianWind {
  readonly displacement = { value: new Float32Array(4 * WALKER_SLOTS) };
  private readonly wakes: Wake[] = [];
  private count = 0;
  private time = 0;
  private wetness = 0;
  private active = false;

  prepare(course: PeriodCityCourse, cars: readonly PassingCar[] | undefined, time: number, wetness: number) {
    this.count = 0;
    this.active = !!cars;
    if (!cars) return;
    this.time = time;
    this.wetness = wetness;
    for (const car of cars) {
      const speed = Math.abs(car.speed);
      if (car.retired || speed <= 6) continue;
      const point = poseAt(course, car.p);
      const wake = this.wakes[this.count++] ??= { x: 0, y: 0, z: 0, dx: 0, dz: 0, speed: 0, strength: 0 };
      wake.x = point.x + car.lateral * Math.cos(point.heading);
      wake.y = point.y;
      wake.z = point.z - car.lateral * Math.sin(point.heading);
      wake.dx = Math.sin(point.heading + car.yaw) * Math.sign(car.speed);
      wake.dz = Math.cos(point.heading + car.yaw) * Math.sign(car.speed);
      wake.speed = speed;
      wake.strength = smoothstep(speed, 6, 42);
    }
  }

  /** Solve once per close figure. XY hold the faster response of the
   * loose hair and nylon, ZW the heavier garment, in the wearer's frame. */
  sample(slot: number, x: number, y: number, z: number, yaw: number, distanceSq: number) {
    if (!this.active || distanceSq >= 32 ** 2) return 0;
    const fade = 1 - smoothstep(distanceSq, 18 ** 2, 32 ** 2);
    // Nearby people share the same advancing gust, including at rest.
    const phase = this.time * 2.17 - .29 * x + .13 * z;
    const ripple = Math.sin(2.41 * phase - .46 * z);
    const gust = .11 + .13 * Math.sin(phase);
    let hx = gust + .053 * ripple, hz = .068 * Math.sin(.73 * phase) - .36 * gust;
    let cx = .079 + .107 * Math.sin(phase - .35), cz = -.38 * cx + .017 * ripple;
    for (let i = 0; i < this.count; i++) {
      const w = this.wakes[i]!;
      const rx = x - w.x, rz = z - w.z;
      const behind = -(rx * w.dx + rz * w.dz);
      if (behind <= -2.2 || behind >= 34) continue;
      const side = rx * w.dz - rz * w.dx;
      const width = Math.abs(side);
      if (width >= 11 || Math.abs(y - w.y) >= 4) continue;
      const pressure = w.strength * (1 - smoothstep(width, 1.5, 11)) *
        (1 - smoothstep(Math.abs(y - w.y), 1.3, 4)) * (1 - smoothstep(behind, 21, 34));
      // Local straight-line approximation over the short wake. The air
      // reaches the opposite kerb later than it reaches the near shoulder.
      const front = (behind + 2.2) / w.speed - .008 * width;
      const tail = front - 4.3 / w.speed;
      const outward = pressure * Math.sign(side);
      const quick = response(tail, 23, 6);
      const slow = response(tail, 14, 4);
      const hair = outward * (response(front, 23, 6) - .69 * quick);
      const cloth = outward * (response(front, 14, 4) - .57 * slow);
      hx += w.dz * hair + w.dx * quick * pressure;
      hz += -w.dx * hair + w.dz * quick * pressure;
      cx += w.dz * cloth + w.dx * slow * pressure;
      cz += -w.dx * cloth + w.dz * slow * pressure;
    }
    // Limit overlapping wakes. Damp cloth carries more water than the
    // loose hair. Rotate after superposition so opposite kerbs agree.
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const light = fade * (1 - .18 * this.wetness) / Math.sqrt(1 + .54 * (hx * hx + hz * hz));
    const heavy = fade * (1 - .33 * this.wetness) / Math.sqrt(1 + .54 * (cx * cx + cz * cz));
    const out = this.displacement.value;
    out[4 * slot] = light * (hx * c - hz * s);
    out[4 * slot + 1] = light * (hx * s + hz * c);
    out[4 * slot + 2] = heavy * (cx * c - cz * s);
    out[4 * slot + 3] = heavy * (cx * s + cz * c);
    return (slot + 1) * WIND_BIT;
  }
}

// Weights are in metres. Apply after the hand, head and cycle transforms
// so the wind is independent of the stance and of a mirrored supporter.
export const WIND_POSE = /* glsl */ `
    vec2 windSlope = vec2(0.);
    if (windSlot >= 0 && (hair || joint == 3. || garment.w == 29. ||
        garment.w == 16. || garment.w == 8. || joint == 2.)) {
      vec4 wind = walkerWind[windSlot];
      vec2 motion = vec2(0.);
      float y = position.y;
      if (hair) {
        // A pageboy hangs below the ear. Near the brow, bend only the
        // last part of the fringe. Keep glasses, bands and roots pinned.
        float free = garment.w == 13. || bobbed ? 1.-smoothstep(1.39,1.565,y) : 0.;
        float end = styled ? smoothstep(.51,1.,pattern.y) : 0.;
        float fringe = withCap || withBand ? 0. : end * smoothstep(.028,.088,position.z);
        float loose = fineHair && pattern.z > 5.5 ? .0035 * end : 0.;
        motion = wind.xy * (.019*free + .005*fringe + loose);
        // Deflect along the cheek instead of forcing the locks into it.
        if (position.x * motion.x < 0.) motion.x *= .32;
        posed.y += 3.8 * dot(motion,motion);
      } else if (garment.w == 29.) {
        motion = .042 * wind.xy * (1.-smoothstep(1.4,1.55,y));
      } else if (garment.w == 16.) {
        motion = .069 * wind.xy * pattern.x * pattern.x;
      } else if (joint == 3.) {
        // Move the entire sewn section together. Let the lighter fold
        // overtake the hem. Account for the changing slope in its normal.
        float t = clamp((.929-y)*1.84,0.,1.);
        vec2 bow = .022 * wind.xy;
        vec2 hem = .038 * wind.zw;
        motion = t * (hem*t + bow*(1.-t));
        windSlope = -1.84 * (2.*t*hem + (1.-2.*t)*bow) * step(.001,t) * step(t,.999);
        posed.y += dot(motion,motion);
      } else if (garment.w == 8. || (joint == 2. && garment.w >= 25. && garment.w <= 27.)) {
        // The cuff and shoulder remain fixed. The sleeve bunches first
        // at the elbow, with the free fold trailing on the return.
        vec2 air = supporter ? wind.xy : wind.zw;
        float scale = joint == 4. ? 4.28 : 2.3;
        float t = clamp((y - (joint == 4. ? 1.19 : .874))*scale,0.,1.);
        float span = t*(1.-t);
        vec2 fold = .125*air + .28*(t-.5)*wind.xy;
        motion = span*span*fold;
        windSlope = scale * span * (2.*(1.-2.*t)*fold + .28*span*wind.xy);
      }
      posed.xz += motion;
    }
`;

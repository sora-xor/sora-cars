import { CONTROL } from '../rules';
import { isAnalogSteering, isDriveControl, steeringStrength, type AnalogSteering } from './controls';
import { courseCurvature, courseGap, courseHeading, courseLast, mayReachRail, railClearance, sampleCourse, type DriveCourse } from './course';
import { DAMAGE_LIMIT, RAIL_DAMAGE_FROM, addDamage, breakParts, emptyDamage, impactPoints, type CarDamage } from './damage';
import { atan, atan2, clamp, cos, sin, wrapAngle } from './dmath';
import { CABIN_STRENGTH, CAR_SURFACE, CONTACT_VERSION, PROP_CRUSH_SHARE, PROP_SURFACE, RAIL_CRUSH_SHARE, RAIL_SEVERITY, RAIL_SURFACE, boxOutline, carOutline, compliance, crushBody, findContact, isContactVersion,
  resolveContact, type Contact, type ContactVersion, type Impulse, type Outline, type Rigid } from './impact';
import { carEffects, copyBody, loadParts, newBody, settleParts, wearParts, type CarBody } from './parts';
import type { VehicleSpec } from './vehicle';

/** Local practice and story races: a rigid-body car model in road coordinates.
 *
 * Cars carry momentum. Tyres follow a combined-slip Pacejka curve with load
 * transfer and downforce; the rear-drive coupe can power-slide and drift.
 * Walls, other cars and breakaway props exchange impulses with restitution and
 * friction at the actual contact point, so contact deflects, spins and slows a
 * car instead of stopping it. Damage builds from each impact's delta-v; panels
 * break away and a car past DAMAGE_LIMIT is wrecked. Current races resolve
 * contact with impact.ts and wear each part with parts.ts (contactVersion 2);
 * the box contacts below replay earlier recordings.
 *
 * Everything is deterministic: fixed steps, fixed order and only exact IEEE
 * operations (see dmath.ts), so a replay of the controls reproduces the race.
 * Live and staked races keep the native RaceV1 relation; this model never
 * reaches a proof, a ledger or settlement.
 */
export const DRIVE_RULES = 'SoraDriveV1';
export const DRIVE_HZ = 30;
/** Time on camera after the flag, before the remaining drivers are fast-forwarded. */
export const FINISH_ROLL_TICKS = 2 * DRIVE_HZ;
const SUBSTEPS = 4;
const DT = 1 / (DRIVE_HZ * SUBSTEPS);
const G = 9.81;
/** Tyre curve: peak near 9° of slip, about 80% of the peak when sliding. */
const TYRE_B = 11, TYRE_C = 1.4;
const MAX_TYRE_DEMAND = 0.98;
/** Front slip needed for this share of the tyre's peak lateral force. */
function corneringSlip(demand: number): number {
  const lean = atan2(demand, Math.sqrt(1 - demand * demand)) / TYRE_C;
  return sin(lean) / cos(lean) / TYRE_B;
}
const MAX_CORNERING_SLIP = corneringSlip(MAX_TYRE_DEMAND);
/** What traction control and ABS always leave the pedals, as a share of an axle's grip, however hard the car is
 * cornering, and the braking (m/s²) cornering brake control always allows: a car past the limit must still slow down. */
const TRACTION_FLOOR = 0.15, BRAKE_FLOOR = 0.25, STABLE_BRAKING = 3;
/** Wall and car contact: some bounce, plenty of scrape. */
const WALL_RESTITUTION = 0.22, WALL_FRICTION = 0.26;
const CAR_RESTITUTION = 0.28, CAR_FRICTION = 0.38;
/** A wreck stays solid this long, then is towed (becomes a ghost). */
const WRECK_SOLID_TICKS = 90;
/** Brake held at a standstill this long selects reverse. */
const REVERSE_DELAY_TICKS = 8;
const REVERSE_SPEED = 9;
/** Recheck individual props if an impact or high speed carries the car outside its tick's tested window. */
const PROP_WINDOW_RADIUS = 8;
/** Distance a car's centre may move before its tick's guard-rail bound expires. */
const RAIL_WINDOW_RADIUS = 4;
/** Along-road range admitted by the breakaway-prop contact test. */
const BREAKAWAY_REACH = 4;
/** A car that gains no ground for this long (stuck, spun round or driving the
 * wrong way) is put back on the road by the marshals. */
export const RECOVERY_TICKS = 150;
/** Sideslip (rad) a held drift settles at with full steering lock, and how
 * fast (per second) the rear tyres let go and bite again. */
const DRIFT_ANGLE = 0.45, SLIDE_RATE = 4;
/** Everyone tows in a slipstream; the garage's wind-tunnel body tows more. */
const NATURAL_DRAFT = 0.15;
/** The garage's launch traction works up to 160 km/h, as its card says. */
export const LAUNCH_SPEED = 160 / 3.6;
/** Drift charge: bends of at least this curvature (1/m) count, and a tight corner
 * (380 m radius, curve 2 in RaceV1) earns the spec's full charge per tick. */
export const DRIFT_BEND = 0.001;
const TIGHT_CORNER = 1 / 380;
/** Seconds ahead the steering looks for the road's bend (roadWheel). */
const ROAD_WHEEL_AHEAD = [0.25, 0.5] as const;

/** Path curvature (1/m) at full steering lock. Slow, it is the wheels' lock;
 * at speed, the tyres' dry cornering limit with a little to spare, so a held key
 * corners as hard as the car can and a tap at 250 km/h is a gentle correction. */
export function steeringCurvature(spec: VehicleSpec, forward: number, speed: number): number {
  const length = spec.cgToFront + spec.cgToRear;
  const limit = spec.grip * G * (1 + spec.downforce * speed * speed / 5184) * 1.15 / Math.max(1, forward * forward);
  // On [0, 1] rad, sin(x) >= 0.84 x and cos(x) <= 1. The looser half-angle
  // bound also covers polynomial rounding. At speed the tyres set the limit.
  if (spec.steerLock >= 0 && spec.steerLock <= 1 && length > 0 && limit * length < 0.5 * spec.steerLock) return limit;
  return Math.min(sin(spec.steerLock) / cos(spec.steerLock) / length, limit);
}

/** The steering position after one substep towards `target` (−1, 0 or 1).
 * Keys are all or nothing, so how fast the wheel winds on is the keyboard's
 * sensitivity: a third of a second at town speeds, about 0.6 s at 100 km/h and
 * 1.1 s at 250 km/h. A tap is then a small correction and only a held key
 * corners at the limit; at 120 km/h a 0.3 s press turns the car about 4°, where
 * winding on in a fifth of a second turned it 12° and keyboard drivers slid from
 * rail to rail. Turning into a bend, the wheel winds on quickly to half again as
 * far as the road itself turns, and a tenth further (`bend`, its position that
 * follows the road; see `roadWheel`): a driver who turns in late can still catch
 * the bend. The local driver's initialReach also gives taps on straights
 * a prompt response. Past that the wheel winds on slowly.
 *
 * Released, the wheel is straight again in a twentieth of a second (UNWIND), so
 * the car stops turning when the key comes up. Keyboard drivers who steer by
 * what they see, a fifth of a second late, mostly hit the rails by turning in
 * late and then still turning when the car came off the outside rail, which sent
 * it across the road to the other one. With the wheel straightening in a sixth
 * of a second they touched Hakone's rails 11.5 times a kilometre and crossed to
 * the other rail 5.4 times; now 8.8 and 2.1, with a third of the damage
 * (docs/driving-model.md). Unwinding more slowly made them weave. */
const UNWIND = 20;
export function steerSubstep(steer: number, target: number, forward: number, bend = 0, initialReach = 0): number {
  const delta = target - steer;
  const unwinding = delta !== 0 && Math.sign(delta) !== Math.sign(steer) && steer !== 0;
  const reach = target * bend > 0 ? Math.max(initialReach, Math.min(1, 1.5 * Math.abs(bend) + 0.1)) : initialReach;
  if (!unwinding && Math.abs(steer) < reach) {
    const next = steer + target * 8 / (1 + Math.max(0, forward - 15) / 40) * DT;
    return Math.abs(next) < reach ? next : target * reach;
  }
  const rate = unwinding ? UNWIND : 3 / (1 + Math.max(0, forward - 10) / 25);
  return steer + clamp(delta, -rate * DT, rate * DT);
}
/** The wheel position that follows the road where a held key is turning: its
 * sharpest curve that way from here to half a second ahead. */
export function roadWheel(course: DriveCourse, spec: VehicleSpec, car: DriveCar, target: number, speed: number, currentKappa?: number, fullLock?: number): number {
  if (target === 0 || car.u < 5) return 0;
  let kappa = (currentKappa ?? courseCurvature(course, car.s)) * target;
  for (const ahead of ROAD_WHEEL_AHEAD) kappa = Math.max(kappa, courseCurvature(course, car.s + car.u * ahead) * target);
  return kappa <= 0 ? 0 : target * Math.min(1, kappa / (fullLock ?? steeringCurvature(spec, car.u, speed)));
}
/** The steering position after a whole tick with `target` held. Pass roadWheel's
 * position for that key as `bend` to predict the wheel as the race moves it:
 * quickly into a bend, as far as the road turns. */
export function steerTick(steer: number, target: number, forward: number, bend = 0): number {
  for (let sub = 0; sub < SUBSTEPS; sub++) steer = steerSubstep(steer, target, forward, bend);
  return steer;
}

const LEGACY_CROSS_SPEED = 4; // m/s
const CROSS_SPEED = 3.5; // m/s, roughly one lane per second
const STEER_PREVIEW = 0.25; // seconds
const SPEED_PREVIEW = STEER_PREVIEW + 0.5 / UNWIND; // allow half a stroke to unwind
const RECENTER_TIME = 1.25; // seconds at full steering authority
/** Original digital assist, retained for Arcade recordings with just a
 * steeringSlot and for Street v5. */
function legacyPlayerSteering(course: DriveCourse, car: DriveCar, target: number, lock: number, bend: number, sideslip: number, tick: number): number {
  if (target) car.lastSteer = tick;
  const released = car.lastSteer === undefined ? 1 : (tick - car.lastSteer) / DRIVE_HZ;
  // Fast return stops at centre. Carrying that rate past zero made a small
  // reversal several times stronger than the same press from straight.
  if (released >= 1 || target * car.steer < 0) return steerSubstep(car.steer, 0, car.u);
  const next = steerSubstep(car.steer, target, car.u, bend, 0.16);
  const heading = car.psi + sideslip;
  const weight = clamp((car.u - 5) / 6, 0, 1) * clamp((0.8 - Math.abs(heading)) / 0.4, 0, 1);
  if (weight === 0 || lock <= 0) return next;
  const yaw = car.u * lock;
  const turn = (courseHeading(course, car.s + car.u * STEER_PREVIEW) - courseHeading(course, car.s)) / STEER_PREVIEW;
  if (target) {
    // Ease off near the original cross-road speed. Reserve the
    // bend's own turn so a held key can still reach full lock.
    const limit = (Math.max(0, target * turn) + (LEGACY_CROSS_SPEED / car.u - target * heading) / STEER_PREVIEW) / yaw;
    const trimmed = target * clamp(limit, 0, Math.abs(next));
    return next + (trimmed - next) * weight;
  }
  // Countersteer gently on release. Fade out in bends and over the last
  // quarter of a second so letting go cannot steer through the course.
  const recent = Math.min(1, 4 * (1 - released));
  const straight = clamp(1 - Math.abs(turn) / (yaw * 0.35), 0, 1);
  const settle = weight * recent * straight * clamp(-7 * heading / yaw, -0.4, 0.4);
  return car.steer + clamp(settle - car.steer, -UNWIND * DT, UNWIND * DT);
}

/** Scale the whole steering stroke, including its initial response. A
 * small stick movement cannot wind up to full lock if held long enough. */
function steerStroke(car: DriveCar, direction: number, strength: number, bend: number, initialReach = 0): number {
  if (Math.abs(car.steer) > strength) {
    return car.steer + clamp(direction * strength - car.steer, -UNWIND * DT, UNWIND * DT);
  }
  return strength * steerSubstep(car.steer / strength, direction, car.u, bend, initialReach);
}

const recoveryFade = (time: number) => Math.min(1, 4 * time);

/** A lighter input starts its own recovery without cutting short the
 * stronger one. Keep the latter on its original clock so a held nudge
 * cannot prolong full countersteering through the next bend. */
function retainRecovery(car: DriveCar, input: number, dt: number): void {
  const time = car.recenterTime ?? 0, strength = car.recenterStrength ?? 0;
  const retained = (car.priorRecoveryStrength ?? 0) * recoveryFade(car.priorRecoveryTime ?? 0);
  if (input && input < strength && strength * recoveryFade(time) > retained) {
    car.priorRecoveryTime = time;
    car.priorRecoveryStrength = strength;
  }
  if (car.priorRecoveryTime) {
    car.priorRecoveryTime = Math.max(0, car.priorRecoveryTime - dt);
    if (!car.priorRecoveryTime || input >= (car.priorRecoveryStrength ?? 0)) car.priorRecoveryTime = car.priorRecoveryStrength = 0;
  }
}

/** Only count time when the wheel can actually correct the car. Braking
 * can briefly carry the body velocity past zero without selecting reverse. */
function updateRecovery(car: DriveCar, input: number, dt: number, version: 3 | 4): void {
  if (car.reverse || car.u < -0.5) {
    car.recenterTime = car.recenterStrength = 0;
    if (car.priorRecoveryTime) car.priorRecoveryTime = car.priorRecoveryStrength = 0;
    return;
  }
  if (car.drifting || car.slide > 0 || car.oil) input = 1;
  if (version === 4) retainRecovery(car, input, dt);
  if (input) {
    // Version 3 recordings decay the previous turn on every stick input.
    const prior = version === 3 ? (car.recenterStrength ?? 0) * recoveryFade(car.recenterTime ?? 0) : 0;
    car.recenterStrength = Math.max(input, prior * (1 - 2 * dt));
    car.recenterTime = RECENTER_TIME;
  } else if (car.recenterTime) {
    car.recenterTime = Math.max(0, car.recenterTime - dt);
    if (!car.recenterTime) car.recenterStrength = 0;
  }
}

/** Limit motion across the road, never target a lane. The angle of travel
 * includes sideslip because a sliding car can point straight ahead. */
function playerSteering(course: DriveCourse, car: DriveCar, direction: number, strength: number, lock: number, bend: number, sideslip: number, tick: number, version: AnalogSteering): number {
  const revised = version !== 2;
  const speedWeight = revised ? clamp((car.u - 2) / 8, 0, 1) : clamp((car.u - 5) / 6, 0, 1);
  const active = speedWeight > 0 && !car.drifting && !car.oil;
  const heading = car.psi + sideslip;
  const turn = active ? (courseHeading(course, car.s + car.u * STEER_PREVIEW) - courseHeading(course, car.s)) / STEER_PREVIEW : 0;
  let timeLeft: number, easing = false;
  if (revised) {
    // As the road turns away, a nudge towards the outside should not
    // renew the correction that was pulling the car into the bend.
    easing = version === 4 && direction * turn < 0 && direction * heading * car.u > CROSS_SPEED * strength;
    updateRecovery(car, direction && !easing ? strength : 0, DT * speedWeight, version);
    timeLeft = car.recenterTime ?? 0;
  } else {
    // First analog recordings aged the correction even while stopped.
    if (!active && (car.reverse || car.u < 0)) car.lastSteer = undefined;
    else if (direction || (active ? car.slide > 0 : car.drifting || car.oil)) car.lastSteer = tick;
    timeLeft = car.lastSteer === undefined ? 0 : RECENTER_TIME - (tick - car.lastSteer) / DRIVE_HZ;
  }
  if (!active) {
    return revised && direction * car.steer < 0 ? steerSubstep(car.steer, 0, car.u) : steerStroke(car, direction, strength, bend);
  }
  let next = direction * car.steer < 0 ? steerSubstep(car.steer, 0, car.u) : steerStroke(car, direction, strength, bend, 0.16);
  if (revised && direction * bend > 0 && direction * car.steer >= 0 && Math.abs(car.steer) < strength) {
    // The end of the fast turn-in moves as the bend changes. Following it
    // by tiny increments could stall the wheel even on a held input.
    const gradual = steerStroke(car, direction, strength, 0);
    if (direction * gradual > direction * next) next = gradual;
  }
  // Help a drift unwind while the car is still travelling forward. Fade
  // out at walking pace and as the car spins broadside to the road.
  const weight = speedWeight * clamp((Math.PI / 2 - Math.abs(heading)) / 0.5, 0, 1);
  if (weight === 0 || lock <= 0 || (timeLeft <= 0 && !easing)) return next;
  const yaw = car.u * lock;
  let excess = heading;
  if (direction && direction * heading >= 0) {
    // At launch the same heading carries the car across the road faster
    // every tick. Allow for the speed it will reach as the tyres take hold.
    const speed = car.u + Math.max(0, car.surge) * (revised ? SPEED_PREVIEW : STEER_PREVIEW);
    const allowance = Math.max(0, direction * turn) * (version === 4 ? strength : 1);
    const limit = (allowance + (CROSS_SPEED * strength / speed - direction * heading) / STEER_PREVIEW) / yaw;
    if (!revised || limit >= 0) {
      if (direction * next < 0) return next;
      const trimmed = next + (direction * clamp(limit, 0, Math.abs(next)) - next) * weight;
      // Easing off cannot straighten the wheel faster than releasing it.
      if (version === 4 && direction * car.steer > strength) {
        return car.steer + clamp(trimmed - car.steer, -UNWIND * DT, UNWIND * DT);
      }
      return trimmed;
    }
    // Straightening the wheels alone leaves the car moving diagonally.
    // Unwind only the angle beyond the driver's new request.
    excess = -direction * limit * yaw * STEER_PREVIEW;
  }
  // A deliberate correction gets at least the return force of letting go.
  // The stick can then take over smoothly as the car straightens out.
  const straight = clamp(1 - Math.abs(turn) / (yaw * 0.35), 0, 1);
  // Small line corrections need less lock than a sideways slide.
  const lockLimit = Math.min(0.9, 0.4 + 1.6 * Math.abs(heading));
  const correction = (time: number, amount: number) => {
    const bound = lockLimit * amount;
    return weight * straight * recoveryFade(time) * clamp(-7 * excess / yaw, -bound, bound);
  };
  let settle = correction(timeLeft, revised ? car.recenterStrength ?? 0 : 1);
  if (car.priorRecoveryTime && car.priorRecoveryStrength) {
    const prior = correction(car.priorRecoveryTime, car.priorRecoveryStrength);
    if (Math.abs(prior) > Math.abs(settle)) settle = prior;
  }
  const wanted = direction * heading < 0 ? direction * Math.max(direction * next, direction * settle * (1 + 0.1 * strength)) : settle;
  return car.steer + clamp(wanted - car.steer, -UNWIND * DT, UNWIND * DT);
}

export const enum DriveStatus { Racing = 0, Finished = 1, Wrecked = 2, TimedOut = 3 }

export interface DriveCar {
  readonly slot: number;
  /** Progress (m, unwrapped), lateral offset (m, right positive) and heading relative to the road (rad, clockwise). */
  s: number; d: number; psi: number;
  /** Body-frame velocity (m/s forward, m/s right) and yaw rate (rad/s, clockwise). */
  u: number; v: number; r: number;
  /** Steering position −1 (full left) to 1 (full right), and the front wheel angle it produced (rad). */
  steer: number; wheel: number;
  /** Legacy replay timer (steering versions 1 and 2). */
  lastSteer?: number;
  /** Remaining correction time and recent input strength, including across a stop. */
  recenterTime?: number; recenterStrength?: number;
  /** Stronger recovery still unwinding while the player steers lightly. */
  priorRecoveryTime?: number; priorRecoveryStrength?: number;
  energy: number;
  status: DriveStatus;
  /** Finishing time in ticks, including the fraction of the tick when the line was crossed. */
  finishTime: number;
  /** The last pose constrained by the rails. Kept with the car so a replay seek can resume the run-off. */
  finishPose?: Readonly<{ s: number; d: number; psi: number; speed: number; wheel: number }>;
  wreckTick: number;
  damage: CarDamage;
  /** Bitmask over CAR_PARTS. */
  detached: number;
  /** Crush, part mounts, suspension and coolant. Absent with contact version 1. */
  body?: CarBody;
  reverse: boolean; stillTicks: number;
  /** Furthest progress reached (m) and ticks since it last grew: the marshals'
   * watch. It starts a wait early, so a slow getaway is left alone. */
  best: number; idle: number;
  /** How far the rear has let go for a drift (0–1), easing in and out. */
  slide: number;
  /** Smoothed longitudinal acceleration for load transfer (m/s²). */
  surge: number;
  /** This tick's feedback for the HUD, effects and sound. */
  boosting: boolean; drifting: boolean; braking: boolean;
  oil: boolean; offroad: boolean; wall: boolean; contact: boolean;
  slipFront: number; slipRear: number;
  /** In another car's slipstream this tick. */
  wake: boolean;
}

export type DrivePropKind = 'oil' | 'sign' | 'planter';
export interface DriveProp {
  readonly kind: DrivePropKind;
  readonly s: number; readonly d: number;
  readonly halfLength: number; readonly halfWidth: number;
}
/** Breakaway props: mass, and the impulse their mounting absorbs as it snaps. */
const PROP_BODY: Readonly<Record<Exclude<DrivePropKind, 'oil'>, { mass: number; anchor: number }>> = {
  sign: { mass: 45, anchor: 300 }, planter: { mass: 180, anchor: 2200 },
};

export type DriveEventKind = 'wall' | 'scrape' | 'car' | 'prop' | 'loose' | 'part' | 'wreck' | 'finish' | 'recover';
/** Presentation record of something that happened this tick; never fed back into the simulation. */
export interface DriveEvent {
  readonly tick: number; readonly kind: DriveEventKind; readonly slot: number;
  /** Other car (car contacts), prop index (prop hits) or CAR_PARTS bit (parts, gone or hanging loose). */
  readonly other: number;
  /** Contact point in road coordinates. */
  readonly s: number; readonly d: number;
  /** Delta-v of this car (m/s); for parts, the car's speed. */
  readonly strength: number;
  /** Velocity of a struck prop or a broken part, in road coordinates (m/s). With contact version 2, also this car's
   * change of velocity in a wall or car contact. */
  readonly vs: number; readonly vd: number;
}

export interface DriveWeather { readonly rain: boolean; readonly wind: number }
export interface DriveRaceSetup {
  readonly course: DriveCourse;
  /** Local driver's slot. Omitted for AI simulations and earlier replays. */
  readonly steeringSlot?: number;
  /** Earlier versions preserve the handling of recorded races. */
  readonly steeringVersion?: 1 | AnalogSteering;
  /** How contacts resolve and what they do to the cars. Earlier recordings use 1. */
  readonly contactVersion?: ContactVersion;
  readonly specs: readonly VehicleSpec[];
  readonly grid: readonly { readonly s: number; readonly d: number }[];
  readonly props: readonly DriveProp[];
  /** Deterministic weather by tick; wind is a crosswind force scale. */
  readonly weather: (tick: number) => DriveWeather;
}

export interface DriveSnapshot {
  readonly tick: number; readonly done: boolean; readonly broken: number;
  readonly propVelocity: readonly (readonly [number, number])[];
  readonly cars: readonly DriveCar[];
}

const copyCar = (car: DriveCar): DriveCar => ({ ...car, damage: { ...car.damage }, ...(car.body ? { body: copyBody(car.body) } : {}) });

function newCar(slot: number, s: number, d: number): DriveCar {
  return { slot, s, d, psi: 0, u: 0, v: 0, r: 0, steer: 0, wheel: 0, energy: 1000, status: DriveStatus.Racing,
    finishTime: 0, wreckTick: -1, damage: emptyDamage(), detached: 0, reverse: false, stillTicks: 0, best: s, idle: -RECOVERY_TICKS, slide: 0, surge: 0,
    boosting: false, drifting: false, braking: false, oil: false, offroad: false, wall: false, contact: false, slipFront: 0, slipRear: 0, wake: false };
}

/** Rigid-body view of a car in another car's road frame. */
interface Body { x: number; y: number; heading: number; vx: number; vy: number; w: number; m: number; inertia: number; hl: number; hw: number }

export class DriveRace {
  readonly course: DriveCourse;
  readonly steeringSlot?: number;
  readonly steeringVersion?: DriveRaceSetup['steeringVersion'];
  readonly contactVersion: ContactVersion;
  readonly specs: readonly VehicleSpec[];
  readonly props: readonly DriveProp[];
  /** Each car's outline, less its crushed metal; rebuilt after a hit. */
  readonly #outlines: (Outline | undefined)[] = [];
  readonly #oilPatches: readonly DriveProp[];
  /** Deterministic weather by tick. */
  readonly weather: (tick: number) => DriveWeather;
  tick = 0;
  done = false;
  /** Bitmask of props knocked down, in catalog order. */
  broken = 0;
  /** Velocity each prop was knocked away with (road coordinates), for its fall. */
  propVelocity: [number, number][];
  cars: DriveCar[];
  events: DriveEvent[] = [];

  constructor(setup: DriveRaceSetup) {
    const count = setup.specs.length;
    if (count < 1 || count > 8 || setup.grid.length !== count) throw new RangeError('A local drive needs 1–8 cars with grid places.');
    if (setup.steeringSlot !== undefined && (!Number.isInteger(setup.steeringSlot) || setup.steeringSlot < 0 || setup.steeringSlot >= count)) throw new RangeError('Invalid steering slot.');
    this.steeringSlot = setup.steeringSlot;
    this.steeringVersion = this.steeringSlot === undefined ? undefined : setup.steeringVersion ?? 4;
    this.contactVersion = setup.contactVersion ?? CONTACT_VERSION;
    if (!isContactVersion(this.contactVersion)) throw new RangeError('Invalid contact version.');
    if (setup.props.length > 30) throw new RangeError('Too many props for the broken-prop mask.');
    this.course = setup.course; this.specs = setup.specs; this.props = setup.props; this.weather = setup.weather;
    this.#oilPatches = setup.props.filter(prop => prop.kind === 'oil');
    this.cars = setup.grid.map((place, slot) => newCar(slot, place.s, place.d));
    if (this.contactVersion === 2) for (const car of this.cars) car.body = newBody();
    this.propVelocity = setup.props.map(() => [0, 0]);
  }

  snapshot(): DriveSnapshot {
    return { tick: this.tick, done: this.done, broken: this.broken, propVelocity: this.propVelocity.map(v => [v[0], v[1]] as const),
      cars: this.cars.map(copyCar) };
  }
  restore(snapshot: DriveSnapshot): void {
    this.tick = snapshot.tick; this.done = snapshot.done; this.broken = snapshot.broken;
    this.propVelocity = snapshot.propVelocity.map(v => [v[0], v[1]]);
    this.cars = snapshot.cars.map(copyCar); this.events = [];
    this.#outlines.length = 0;
  }

  /** True while a car still collides: racing, or a fresh wreck not yet towed. */
  solid(car: DriveCar): boolean {
    return car.status === DriveStatus.Racing || car.status === DriveStatus.Wrecked && this.tick - car.wreckTick < WRECK_SOLID_TICKS;
  }

  /** Finishers no longer collide. Follow the road from the last solid pose and
   * brake to rest before fast-forward. Keep the unsteered simulation separate:
   * Street replays verify its exact final progress, even beyond the line. */
  displayCar(car: DriveCar): DriveCar {
    const pose = car.finishPose;
    if (!pose) return car;
    const t = clamp((this.tick - Math.ceil(car.finishTime)) / FINISH_ROLL_TICKS, 0, 1);
    const distance = pose.speed * (FINISH_ROLL_TICKS / DRIVE_HZ) * t * (1 - t / 2);
    // Street sprints end at the line. Arcade has a run-off and circuits wrap.
    const end = this.course.wraps ? Infinity : courseLast(this.course);
    const s = Math.min(end, pose.s + distance);
    const speed = this.done || s >= end ? 0 : pose.speed * (1 - t);
    // Straighten over the first 30 m. A car with no road left stays exactly where it stopped.
    const roll = clamp((s - pose.s) / 30, 0, 1);
    const align = 1 - roll;
    const psi = pose.psi * align * align;
    const spec = this.specs[car.slot]!;
    const extent = spec.halfWidth * Math.abs(cos(psi)) + spec.halfLength * Math.abs(sin(psi));
    const room = Math.max(0, sampleCourse(this.course, s).halfWidth + this.course.railOffset * align - extent);
    const d = clamp(pose.d * (1 - roll / 2), -room, room);
    return { ...car, s, d, psi, u: speed, v: 0, r: 0, wheel: pose.wheel * align, steer: 0,
      braking: true, boosting: false, drifting: false, reverse: false, slipFront: 0, slipRear: 0, oil: false, offroad: false };
  }

  step(controls: readonly number[]): void {
    if (controls.length !== this.cars.length || controls.some((c, slot) =>
      !isDriveControl(c, slot === this.steeringSlot && isAnalogSteering(this.steeringVersion)))) throw new RangeError('Invalid drive controls.');
    this.events = [];
    if (this.done) return;
    const weather = this.weather(this.tick);
    const before = this.cars.map(car => car.s);
    const propClearance = this.cars.map(car => this.#propsNear(car) ? 0 : PROP_WINDOW_RADIUS);
    const railRoom = this.cars.map(car => {
      const { halfLength, halfWidth } = this.specs[car.slot]!;
      // Rotation preserves the circumscribed radius. Pad for the deterministic
      // trigonometric polynomial and rounding at the rail boundary.
      const radius = Math.sqrt(halfLength * halfLength + halfWidth * halfWidth) * (1 + 1e-10);
      return railClearance(this.course, car.s - RAIL_WINDOW_RADIUS, car.s + RAIL_WINDOW_RADIUS, radius);
    });
    const wake = this.cars.map(car => this.#inWake(car));
    for (const car of this.cars) {
      car.wall = car.contact = car.oil = car.offroad = false; car.wake = wake[car.slot]!;
      const control = car.status === DriveStatus.Racing ? controls[car.slot]! : 0;
      const spec = this.specs[car.slot]!;
      car.boosting = car.status === DriveStatus.Racing && (control & CONTROL.boost) !== 0 && (control & CONTROL.throttle) !== 0
        && car.energy >= spec.boostCost && car.u > 8;
      car.drifting = car.status === DriveStatus.Racing && (control & CONTROL.drift) !== 0;
      car.braking = (control & CONTROL.brake) !== 0;
      if (car.status === DriveStatus.Racing) {
        if (car.braking && !(control & CONTROL.throttle) && car.u < 0.4 && car.u > -0.4) car.stillTicks++;
        else if (!car.braking || control & CONTROL.throttle) car.stillTicks = 0;
        if (car.stillTicks >= REVERSE_DELAY_TICKS) car.reverse = true;
        if (!car.braking || control & CONTROL.throttle) car.reverse = false;
      } else car.reverse = false;
    }
    for (let sub = 0; sub < SUBSTEPS; sub++) {
      for (const car of this.cars) {
        const nearProps = Math.abs(car.s - before[car.slot]!) >= propClearance[car.slot]!;
        this.#drive(car, car.status === DriveStatus.Racing ? controls[car.slot]! : 0, weather, wake[car.slot]!, nearProps);
      }
      for (const car of this.cars) if (this.solid(car)) {
        const origin = before[car.slot]!;
        if (car.s >= origin - RAIL_WINDOW_RADIUS && car.s <= origin + RAIL_WINDOW_RADIUS
          && Math.abs(car.psi) <= Math.PI && Math.abs(car.d) < railRoom[car.slot]!) continue;
        if (this.contactVersion === 1) this.#walls(car); else this.#hitWalls(car);
      }
      for (let i = 0; i < this.cars.length; i++) {
        const a = this.cars[i]!;
        if (!this.solid(a)) continue;
        for (let j = i + 1; j < this.cars.length; j++) {
          const b = this.cars[j]!, gap = courseGap(this.course, a.s, b.s);
          if (Math.abs(gap) > 6 || Math.abs(b.d - a.d) > 5 || !this.solid(b)) continue;
          if (this.contactVersion === 1) this.#cars(a, b, gap); else this.#hitCars(a, b, gap);
        }
      }
      for (const car of this.cars) {
        if (this.solid(car) && Math.abs(car.s - before[car.slot]!) >= propClearance[car.slot]!) {
          if (this.contactVersion === 1) this.#props(car); else this.#hitProps(car);
        }
      }
    }
    for (const car of this.cars) if (car.body && this.solid(car)) {
      wearParts(car.body, Math.sqrt(car.u * car.u + car.v * car.v), Number(car.offroad) + 1.5 * Number(car.wall), 1 / DRIVE_HZ);
      if (car.body.loose) this.#settle(car, car.s, car.d);
    }
    for (const car of this.cars) {
      const spec = this.specs[car.slot]!;
      if (car.status !== DriveStatus.Racing) continue;
      if (car.boosting) car.energy = Math.max(0, car.energy - spec.boostCost);
      else car.energy = Math.min(1000, car.energy + spec.boostRecharge);
      if (car.drifting && spec.driftCharge > 0 && car.u > 25 && car.slide > 0.9 && Math.abs(car.slipRear) > 0.02) {
        const kappa = courseCurvature(this.course, car.s);
        if (Math.abs(kappa) >= DRIFT_BEND && Math.sign(car.steer) === Math.sign(kappa)) {
          car.energy = Math.min(1000, car.energy + spec.driftCharge * Math.min(2, Math.abs(kappa) / TIGHT_CORNER));
        }
      }
    }
    this.tick++;
    for (const car of this.cars) {
      if (car.status !== DriveStatus.Racing) continue;
      const start = before[car.slot]!;
      if (car.s >= this.course.finish && start < this.course.finish) {
        car.status = DriveStatus.Finished;
        car.finishTime = this.tick - 1 + clamp((this.course.finish - start) / Math.max(1e-9, car.s - start), 0, 1);
        car.finishPose = { s: car.s, d: car.d, psi: car.psi, speed: Math.max(0, car.u * cos(car.psi) - car.v * sin(car.psi)), wheel: car.wheel };
        this.#event('finish', car, -1, car.s, car.d, car.u, 0, 0);
      }
    }
    for (const car of this.cars) {
      if (car.status !== DriveStatus.Racing) continue;
      if (car.s > car.best + 0.05) { car.best = car.s; car.idle = 0; } else car.idle++;
      if (car.idle >= RECOVERY_TICKS) this.#recover(car);
    }
    const remaining = this.cars.filter(car => car.status === DriveStatus.Racing);
    if (this.tick >= this.course.maxTicks) {
      for (const car of remaining) car.status = DriveStatus.TimedOut;
      this.done = true;
    } else if (remaining.length === 0) this.done = true;
  }

  /** Competition order: finishers by time, then running cars by distance, wrecks last. */
  ranking(): number[] {
    const order = this.cars.map(car => car.slot).sort((a, b) => {
      const x = this.cars[a]!, y = this.cars[b]!;
      const group = (car: DriveCar) => car.status === DriveStatus.Finished ? 0 : car.status === DriveStatus.Wrecked ? 2 : 1;
      return group(x) - group(y) || (group(x) === 0 ? x.finishTime - y.finishTime : y.s - x.s) || a - b;
    });
    const ranks = new Array<number>(this.cars.length);
    order.forEach((slot, index) => {
      const previous = index > 0 ? this.cars[order[index - 1]!]! : null, car = this.cars[slot]!;
      const tied = previous && previous.status === car.status && (car.status === DriveStatus.Finished ? previous.finishTime === car.finishTime : previous.s === car.s);
      ranks[slot] = tied ? ranks[previous.slot]! : index + 1;
    });
    return ranks;
  }

  #event(kind: DriveEventKind, car: DriveCar, other: number, s: number, d: number, strength: number, vs: number, vd: number): void {
    this.events.push({ tick: this.tick, kind, slot: car.slot, other, s, d, strength, vs, vd });
  }

  /** Marshals set a stuck car down, at rest and pointing up the road, where it
   * got furthest: as near its own line as the traffic allows. With no gap they
   * try again on the next tick. */
  #recover(car: DriveCar): void {
    const room = Math.max(0, sampleCourse(this.course, car.best).halfWidth - this.specs[car.slot]!.halfWidth - 0.3);
    for (const d of [clamp(car.d, -room, room), 0, -room / 2, room / 2, -room, room]) {
      if (this.cars.some(other => other !== car && this.solid(other)
        && Math.abs(courseGap(this.course, car.best, other.s)) < 7 && Math.abs(other.d - d) < 2.3)) continue;
      car.s = car.best; car.d = d; car.psi = 0; car.u = car.v = car.r = 0;
      car.steer = car.wheel = car.surge = car.slide = 0; car.reverse = false; car.stillTicks = 0; car.idle = 0;
      if (car.lastSteer !== undefined) car.lastSteer = undefined;
      if (car.recenterTime !== undefined) car.recenterTime = car.recenterStrength = 0;
      if (car.priorRecoveryTime) car.priorRecoveryTime = car.priorRecoveryStrength = 0;
      this.#event('recover', car, -1, car.s, car.d, 0, 0, 0);
      return;
    }
  }

  #inWake(car: DriveCar): boolean {
    if (car.status !== DriveStatus.Racing || car.u < 30) return false;
    return this.cars.some(other => other !== car && other.status === DriveStatus.Racing && Math.abs(other.d - car.d) < 1.6
      && courseGap(this.course, car.s, other.s) > 4.5 && courseGap(this.course, car.s, other.s) < 26);
  }

  /** One substep of tyre, engine, brake, aero and gravity forces. */
  #drive(car: DriveCar, control: number, weather: DriveWeather, wake: boolean, nearProps: boolean): void {
    const spec = this.specs[car.slot]!, road = sampleCourse(this.course, car.s);
    const racing = car.status === DriveStatus.Racing, wrecked = car.status === DriveStatus.Wrecked;
    const effects = carEffects(car);
    const throttle = racing && (control & CONTROL.throttle) !== 0;
    const brake = racing ? car.braking && !car.reverse : true;
    const drift = car.drifting;
    const target = racing ? Number((control & CONTROL.right) !== 0) - Number((control & CONTROL.left) !== 0) : 0;
    const speed = Math.sqrt(car.u * car.u + car.v * car.v);
    const fullLockCurvature = steeringCurvature(spec, car.u, speed);
    const a = spec.cgToFront, b = spec.cgToRear, length = a + b;
    // Normal loads: weight with downforce, moved front-to-back by acceleration.
    const aero = 1 + spec.downforce * speed * speed / 5184;
    const weight = spec.mass * G * aero;
    const transfer = spec.mass * car.surge * spec.cgHeight / length;
    const front = Math.max(0.15 * weight, weight * b / length - transfer);
    const rear = Math.max(0.15 * weight, weight * a / length + transfer);
    // Surface: rain, oil under each axle, and the verge beyond the road edge.
    const c = cos(car.psi), s = sin(car.psi);
    const oilFront = nearProps && this.#onOil(car, a, c, s), oilRear = nearProps && this.#onOil(car, -b, c, s);
    car.oil = car.oil || oilFront || oilRear;
    const offroad = Math.abs(car.d) > road.halfWidth;
    car.offroad = car.offroad || offroad;
    const surface = (weather.rain ? spec.rainGrip : 1) * (offroad ? spec.offroadGrip : 1) * spec.grip * effects.grip;
    const muFront = surface * (oilFront ? spec.oilGrip : 1);
    // Steering assist. The held key asks for a path curvature, at speed the
    // tyres' cornering limit, so a tap at 250 km/h is a gentle correction. The
    // front wheels point where the front axle travels on that path (the body's
    // sideslip plus the turn), and a little further: the slip angle the tyres
    // need to carry their share of the corner on this surface. A slide is
    // therefore countersteered automatically, and the yaw-rate part of the front
    // tyre's slip (its natural damping) is left alone. At walking pace the
    // wheels simply turn to the kinematic angle.
    const moving = car.u > 0 ? clamp((car.u - 3) / 5, 0, 1) : 0;
    const sideslip = atan2(car.v, Math.max(Math.abs(car.u), 0.5));
    const player = racing && car.slot === this.steeringSlot;
    // The slide can finish later in this substep, before the stability
    // torque is applied. All analog versions catch that first instant.
    const manual = player && !drift && (car.slide === 0 || isAnalogSteering(this.steeringVersion)) && !car.oil && car.u > 5;
    const bend = roadWheel(this.course, spec, car, target, speed, road.kappa, fullLockCurvature);
    if (player && isAnalogSteering(this.steeringVersion)) {
      car.steer = playerSteering(this.course, car, target, steeringStrength(control), fullLockCurvature, bend, sideslip, this.tick, this.steeringVersion);
    } else if (manual) {
      car.steer = legacyPlayerSteering(this.course, car, target, fullLockCurvature, bend, sideslip, this.tick);
    } else {
      if (car.lastSteer !== undefined) car.lastSteer = undefined;
      car.steer = steerSubstep(car.steer, target, car.u, bend);
    }
    const curvature = car.steer * fullLockCurvature;
    const demand = car.u * car.u * Math.abs(curvature) / Math.max(1e-6, muFront * G * aero);
    const slip = demand >= MAX_TYRE_DEMAND ? MAX_CORNERING_SLIP : demand === 0 ? 0 : corneringSlip(demand);
    const tyreSlip = curvature < 0 ? -slip : slip;
    // Above 8 m/s the kinematic steering term has zero weight. Keep its signed zero.
    const kinematic = (1 - moving) * (moving === 1 ? curvature : atan(curvature * length));
    const wheel = clamp(moving * (clamp(sideslip, -0.6, 0.6) + a * curvature) + kinematic + tyreSlip, -0.6, 0.6) + effects.pull;
    car.wheel = wheel;
    // Slightly wider rear tyres: the car understeers gently at the limit.
    // Holding drift lets the rear go; releasing it lets the tyres bite again.
    car.slide = clamp(car.slide + (drift && Math.abs(car.u) > 6 ? SLIDE_RATE : -SLIDE_RATE) * DT, 0, 1);
    const muRear = surface * (oilRear ? spec.oilGrip : 1) * effects.rearGrip * 1.06 * (1 - car.slide * (1 - spec.driftGrip));
    // Longitudinal forces. Launch traction (garage parts) stretches the rear
    // tyres' grip for pulling the car forward below LAUNCH_SPEED, a friction
    // ellipse: traction control keeps the same share of the longer reach, so the
    // extra pull leaves the tyres' cornering grip as it was.
    const pull = throttle && car.u < LAUNCH_SPEED ? 1 + spec.launch : 1;
    // Driver aids. The cornering the car is doing takes grip from each axle in proportion to the weight it
    // carries; traction control and ABS give the pedals only the rest of each tyre's friction circle, so power or
    // the brake in the middle of a bend speeds or slows the car along its line instead of sliding it off. (With
    // fixed shares, 92% of the rear tyres for power and 85% of the fronts for braking whatever the car was doing,
    // full throttle left the rear 39% of its cornering grip and the brake spun the car: see docs/driving-model.md.)
    const cornering = spec.mass * Math.abs(car.u * car.r);
    const gripFront = muFront * front, gripRear = muRear * rear;
    const spareFront = Math.sqrt(Math.max(0, gripFront * gripFront - (cornering * b / length) * (cornering * b / length)));
    const spareRear = Math.sqrt(Math.max(0, gripRear * gripRear - (cornering * a / length) * (cornering * a / length)));
    let driveForce = 0, brakeFront = 0, brakeRear = 0;
    if (throttle) {
      const limit = wake ? ((car.boosting ? spec.boostTopSpeed : spec.topSpeed) + spec.draftSpeed) * 1.02 : car.boosting ? spec.boostTopSpeed : spec.topSpeed;
      const power = (spec.power + (car.boosting ? spec.boostPower : 0)) * effects.power;
      driveForce = power / Math.max(Math.abs(car.u), 6) + (car.boosting ? spec.boostKick : 0);
      driveForce *= clamp((limit - car.u) / (0.025 * limit), 0, 1);
      // Traction control trims wheelspin, and leaves the rear tyres their cornering, unless the driver asks for a slide.
      const traction = (drift ? gripRear : 0.92 * Math.max(TRACTION_FLOOR * gripRear, spareRear)) * pull;
      driveForce = Math.min(driveForce, traction);
    } else if (car.reverse && racing) {
      driveForce = car.u > -REVERSE_SPEED ? -Math.min(6000, muRear * rear * 0.8) : 0;
    }
    if (brake) {
      const force = racing ? spec.brakeForce : wrecked ? 0.35 * spec.brakeForce : 0.25 * spec.brakeForce;
      // Front-biased, with ABS holding each axle below lock, and off the grip its cornering uses, so the tyres can still steer.
      brakeFront = Math.min(0.68 * force, 0.85 * Math.max(BRAKE_FLOOR * gripFront, spareFront));
      brakeRear = Math.min(0.32 * force, 0.7 * Math.max(BRAKE_FLOOR * gripRear, spareRear));
      // Cornering brake control. Braking takes load off the rear axle, which is holding the car's tail in the bend:
      // brake only as hard as leaves it the load that cornering needs, or the tail comes round. A car already
      // sideways brakes with everything.
      if (Math.abs(car.v) < 0.5 * Math.abs(car.u)) {
        const stable = spec.mass * Math.max(STABLE_BRAKING, a / spec.cgHeight * (G * aero - Math.abs(car.u * car.r) / (0.85 * muRear)));
        const total = brakeFront + brakeRear;
        if (total > stable) { brakeFront *= stable / total; brakeRear *= stable / total; }
      }
    }
    if (drift && !throttle && Math.abs(car.u) > 3) brakeRear = Math.max(brakeRear, 0.35 * muRear * rear);
    if (!throttle && !car.reverse && Math.abs(car.u) > 1) brakeRear += spec.coast;
    // Front tyre, in the wheel's own frame.
    const cw = cos(wheel), sw = sin(wheel);
    const frontLateralVelocity = car.v + a * car.r;
    const frontRoll = car.u * cw + frontLateralVelocity * sw, frontSlide = -car.u * sw + frontLateralVelocity * cw;
    const frontLong = -Math.sign(frontRoll) * Math.min(brakeFront, Math.abs(frontRoll) * spec.mass * 0.5 / DT);
    const frontCapacity = Math.sqrt(Math.max(0, (muFront * front) ** 2 - frontLong * frontLong));
    const slipFront = atan2(frontSlide, Math.max(Math.abs(frontRoll), 2));
    let frontLat = -frontCapacity * sin(TYRE_C * atan(TYRE_B * slipFront));
    frontLat = clamp(frontLat, -Math.abs(frontSlide) * spec.mass * (front / weight) / DT, Math.abs(frontSlide) * spec.mass * (front / weight) / DT);
    // Rear tyre: drive or braking, then what grip is left for cornering.
    const rearLateralVelocity = car.v - b * car.r;
    let rearLong = driveForce;
    if (brakeRear > 0) rearLong -= Math.sign(car.u) * Math.min(brakeRear, Math.abs(car.u) * spec.mass * 0.5 / DT);
    const reach = muRear * rear * pull, used = rearLong / reach;
    rearLong = clamp(rearLong, -reach, reach);
    const rearCapacity = pull === 1 ? Math.sqrt(Math.max(0, (muRear * rear) ** 2 - rearLong * rearLong))
      : muRear * rear * Math.sqrt(Math.max(0, 1 - used * used));
    const slipRear = atan2(rearLateralVelocity, Math.max(Math.abs(car.u), 2));
    let rearLat = -rearCapacity * sin(TYRE_C * atan(TYRE_B * slipRear));
    rearLat = clamp(rearLat, -Math.abs(rearLateralVelocity) * spec.mass * (rear / weight) / DT, Math.abs(rearLateralVelocity) * spec.mass * (rear / weight) / DT);
    car.slipFront = slipFront; car.slipRear = slipRear;
    // Body forces: tyres, drag (less in a slipstream), rolling, verge, gravity on grades and crosswind.
    const draft = wake ? NATURAL_DRAFT + spec.draft : 0;
    const resist = spec.drag * effects.drag * (1 - draft) * speed + (speed > 0.1 ? spec.rolling / speed : 0)
      + (offroad && speed > 0.1 ? spec.offroadDrag / speed : 0);
    let fx = frontLong * cw - frontLat * sw + rearLong - resist * car.u;
    let fy = frontLong * sw + frontLat * cw + rearLat - resist * car.v;
    const slope = -spec.mass * G * road.grade;
    fx += slope * c; fy -= slope * s;
    const wind = weather.wind * spec.windLoad * clamp(speed / 72, 0, 1);
    fx += wind * s; fy += wind * c;
    let moment = a * (frontLong * sw + frontLat * cw) - b * rearLat;
    // Stability control outside a drift, as a modern chassis would have it:
    // yaw follows the steering's request within the grip limit and sideslip
    // stays small. Its authority is capped, so a hard hit still spins the car.
    // In a drift, and while the car gathers itself after one, it holds the
    // slide the steering asks for and damps its swing instead, so a held drift
    // settles into a controllable slide and letting go straightens the car.
    if (Math.abs(car.u) > 5) {
      const cap = 0.35 * spec.mass * G * length;
      if (!drift && car.slide === 0) {
        const yawCap = muFront * G * aero / Math.abs(car.u);
        const request = clamp(car.u * car.steer * fullLockCurvature, -yawCap, yawCap);
        const error = car.r - request;
        // Catch the tail as soon as it starts to slide, within the same
        // torque limit as before. Oil and deliberate drifts bypass this aid.
        let correction: number;
        if (manual) correction = (48 * sideslip - 12 * error) * spec.inertia;
        else {
          const gain = Math.sign(error) === Math.sign(car.r) && Math.abs(car.r) > Math.abs(request) ? 7 : 2;
          correction = -error * gain * spec.inertia;
          if (Math.abs(sideslip) > 0.1) correction += (sideslip - Math.sign(sideslip) * 0.1) * 10 * spec.inertia;
        }
        moment += clamp(correction, -cap, cap);
      } else {
        const want = drift ? -car.steer * DRIFT_ANGLE : 0;
        const swing = (car.u * fy - car.v * fx) / (spec.mass * (car.u * car.u + car.v * car.v)) - car.r;
        moment += clamp(((sideslip - want) * 25 + swing * 10) * spec.inertia, -3 * cap, 3 * cap);
      }
    }
    // The body turns under its velocity: rotate (u, v) exactly, which keeps
    // speed constant through a spin, then add the forces.
    const turn = car.r * DT, ct = cos(turn), st = sin(turn), forward = car.u;
    car.u = forward * ct + car.v * st + fx / spec.mass * DT;
    car.v = car.v * ct - forward * st + fy / spec.mass * DT;
    car.r += moment / spec.inertia * DT;
    car.surge += (fx / spec.mass - car.surge) * 0.12;
    // Settle to rest instead of creeping.
    if (!throttle && !car.reverse && Math.abs(car.u) < 0.3 && Math.abs(car.v) < 0.3 && Math.abs(car.r) < 0.15) {
      car.u *= 0.5; car.v *= 0.5; car.r *= 0.5;
    }
    // Frenet integration along the road's centre line.
    const kappa = road.kappa;
    const along = (car.u * c - car.v * s) / Math.max(0.2, 1 - kappa * car.d);
    car.s += along * DT;
    car.d += (car.u * s + car.v * c) * DT;
    car.psi = wrapAngle(car.psi + (car.r - kappa * along) * DT);
  }

  /** Whether any axle can reach oil, or the chassis a breakaway prop, anywhere in this window.
   * Subtract the endpoints in the same order as the contact checks. Where a range spans two nearest
   * lap images, let the individual contact checks resolve the wrap. */
  #propsNear(car: DriveCar): boolean {
    const from = car.s - PROP_WINDOW_RADIUS, to = car.s + PROP_WINDOW_RADIUS;
    const spec = this.specs[car.slot]!, axle = Math.max(Math.abs(spec.cgToFront), Math.abs(spec.cgToRear));
    const rear = from - axle, front = to + axle;
    for (const prop of this.#oilPatches) {
      if (this.#propInRange(rear - prop.s, front - prop.s, prop.halfLength)) return true;
    }
    for (const prop of this.props) {
      if (prop.kind !== 'oil' && this.#propInRange(prop.s - to, prop.s - from, BREAKAWAY_REACH)) return true;
    }
    return false;
  }

  #propInRange(low: number, high: number, reach: number): boolean {
    if (this.course.wraps) {
      const lap = this.course.lapLength, image = Math.round(low / lap);
      if (image !== Math.round(high / lap)) return true;
      low -= image * lap; high -= image * lap;
    }
    return low <= reach && high >= -reach;
  }

  #onOil(car: DriveCar, offset: number, c: number, s: number): boolean {
    const progress = car.s + offset * c, lateral = car.d + offset * s;
    for (const prop of this.#oilPatches) {
      const gap = courseGap(this.course, prop.s, progress);
      if (Math.abs(gap) <= prop.halfLength && Math.abs(lateral - prop.d) <= prop.halfWidth) return true;
    }
    return false;
  }

  #impact(car: DriveCar, deltaV: number, bodyX: number, bodyY: number, s: number, d: number, from?: number): void {
    const spec = this.specs[car.slot]!;
    const points = impactPoints(deltaV, spec.toughness, from);
    if (points <= 0 || car.status === DriveStatus.Finished) return;
    addDamage(car.damage, points, clamp(bodyX / spec.halfLength, -1, 1), clamp(bodyY / spec.halfWidth, -1, 1));
    this.#breakage(car, bodyY, s, d);
  }

  #breakage(car: DriveCar, bodyY: number, s: number, d: number): void {
    const broken = breakParts(car.damage, car.detached, Math.sign(bodyY));
    if (broken) {
      car.detached += broken;
      const vs = car.u * cos(car.psi) - car.v * sin(car.psi), vd = car.u * sin(car.psi) + car.v * cos(car.psi);
      for (let bit = 0; bit < 31; bit++) if (Math.floor(broken / 2 ** bit) % 2 === 1) this.#event('part', car, bit, s, d, Math.sqrt(car.u * car.u + car.v * car.v), vs, vd);
    }
    if (car.status === DriveStatus.Racing && car.damage.total >= DAMAGE_LIMIT) {
      car.status = DriveStatus.Wrecked; car.wreckTick = this.tick; car.boosting = false;
      this.#event('wreck', car, -1, car.s, car.d, car.damage.total, 0, 0);
    }
  }

  /** Guard rails: each corner and the middle of each side against both rails. */
  #walls(car: DriveCar): void {
    const spec = this.specs[car.slot]!;
    const hl = spec.halfLength, hw = spec.halfWidth;
    const c = cos(car.psi), s = sin(car.psi);
    for (let pass = 0; pass < 2; pass++) {
      const kappa = courseCurvature(this.course, car.s), stretch = Math.max(0.2, 1 - kappa * car.d);
      // Bound the rotated chassis and the road's curvature correction before testing all six contact points.
      const extentX = hl * Math.abs(c) + hw * Math.abs(s), extentY = hl * Math.abs(s) + hw * Math.abs(c);
      const lateralReach = Math.abs(car.d) + extentY + Math.abs(kappa) * extentX * extentX / 2;
      const span = extentX / stretch;
      if (!mayReachRail(this.course, car.s - span, car.s + span, lateralReach)) return;
      const points: readonly (readonly [number, number])[] = [[hl, -hw], [hl, hw], [-hl, -hw], [-hl, hw], [0, -hw], [0, hw]];
      let deepest = 0, hitX = 0, hitY = 0, hitSide = 0;
      for (const [px, py] of points) {
        const x = px * c - py * s, y = px * s + py * c;
        const lateral = car.d + y - kappa * x * x / 2;
        const rail = sampleCourse(this.course, car.s + x / stretch).halfWidth + this.course.railOffset;
        const side = lateral > 0 ? 1 : -1, depth = side * lateral - rail;
        if (depth > deepest) { deepest = depth; hitX = x; hitY = y; hitSide = side; }
      }
      if (deepest === 0) return;
      car.wall = true;
      // Push out along the wall normal, then resolve velocity at the contact point.
      const turn = kappa * hitX, nx = hitSide * sin(turn), ny = -hitSide * cos(turn);
      car.d += ny * deepest; car.s += nx * deepest / stretch;
      this.#resolveStatic(car, hitX, hitY, nx, ny, WALL_RESTITUTION, WALL_FRICTION * spec.railFriction, 'wall', -1);
    }
  }

  /** Impulse against an immovable surface. Contact (x, y) is relative to the car, in its road frame. */
  #resolveStatic(car: DriveCar, x: number, y: number, nx: number, ny: number, restitution: number, friction: number, kind: 'wall', other: number): void {
    const spec = this.specs[car.slot]!;
    const c = cos(car.psi), s = sin(car.psi);
    let vx = car.u * c - car.v * s, vy = car.u * s + car.v * c, w = car.r;
    const pvx = vx - w * y, pvy = vy + w * x;
    const vn = pvx * nx + pvy * ny;
    if (vn >= 0) return;
    const rn = x * ny - y * nx;
    const j = -(1 + (vn < -1.5 ? restitution : 0)) * vn / (1 / spec.mass + rn * rn / spec.inertia);
    vx += j * nx / spec.mass; vy += j * ny / spec.mass; w += rn * j / spec.inertia;
    const tx = -ny, ty = nx;
    const tvx = vx - w * y, tvy = vy + w * x, vt = tvx * tx + tvy * ty;
    const rt = x * ty - y * tx;
    const jt = clamp(-vt / (1 / spec.mass + rt * rt / spec.inertia), -friction * j, friction * j);
    vx += jt * tx / spec.mass; vy += jt * ty / spec.mass; w += rt * jt / spec.inertia;
    car.u = vx * c + vy * s; car.v = -vx * s + vy * c; car.r = w;
    const deltaV = Math.sqrt(j * j + jt * jt) / spec.mass;
    const bodyX = x * c + y * s, bodyY = -x * s + y * c;
    const contactS = car.s + x, contactD = car.d + y;
    if (deltaV > 1.2) this.#event(kind, car, other, contactS, contactD, deltaV, 0, 0);
    if (Math.abs(vt) > 6) {
      this.#event('scrape', car, other, contactS, contactD, Math.abs(vt), 0, 0);
      // Grinding along the rail wears the side panels, in proportion to how hard the car leans on it.
      const pressure = clamp(j / spec.mass / 0.05, 0, 1);
      addDamage(car.damage, spec.toughness * 0.0003 * Math.abs(vt) * pressure, clamp(bodyX / spec.halfLength, -1, 1), clamp(bodyY / spec.halfWidth, -1, 1));
      this.#breakage(car, bodyY, contactS, contactD);
    }
    this.#impact(car, deltaV, bodyX, bodyY, contactS, contactD, RAIL_DAMAGE_FROM);
  }

  /** Both cars as rigid bodies in `a`'s road frame (x along the road, y right). */
  #pair(a: DriveCar, b: DriveCar, gap: number): { A: Body; B: Body; turn: number } {
    const turn = courseHeading(this.course, a.s + gap) - courseHeading(this.course, a.s);
    const kappa = Math.abs(gap) > 1e-6 ? turn / gap : courseCurvature(this.course, a.s);
    // The centre line between them is an arc: chord, then B's offset along its own normal.
    const half = turn / 2, chord = Math.abs(kappa) > 1e-6 ? 2 * sin(half) / kappa : gap;
    const cx = chord * cos(half), cy = chord * sin(half);
    const ct = cos(turn), st = sin(turn);
    const body = (car: DriveCar, x: number, y: number, rotate: number, rc: number, rs: number): Body => {
      const spec = this.specs[car.slot]!;
      const c = cos(car.psi), s = sin(car.psi);
      const vx = car.u * c - car.v * s, vy = car.u * s + car.v * c;
      return { x, y, heading: car.psi + rotate, vx: vx * rc - vy * rs, vy: vx * rs + vy * rc, w: car.r,
        m: spec.mass, inertia: spec.inertia, hl: spec.halfLength, hw: spec.halfWidth };
    };
    return { A: body(a, 0, a.d, 0, 1, 0), B: body(b, cx - b.d * st, cy + b.d * ct, turn, ct, st), turn };
  }

  #cars(a: DriveCar, b: DriveCar, gap: number): void {
    const { A, B, turn } = this.#pair(a, b, gap);
    const contact = collideBoxes(A, B);
    if (!contact) return;
    a.contact = b.contact = true;
    const { nx, ny, depth, px, py } = contact;
    const ax0 = A.x, ay0 = A.y, bx0 = B.x, by0 = B.y;
    // Separate the boxes in proportion to their inverse masses.
    const share = 1 / A.m / (1 / A.m + 1 / B.m), push = Math.max(0, depth - 0.005) * 0.85;
    A.x -= nx * push * share; A.y -= ny * push * share;
    B.x += nx * push * (1 - share); B.y += ny * push * (1 - share);
    const rax = px - A.x, ray = py - A.y, rbx = px - B.x, rby = py - B.y;
    const velocity = () => {
      const vax = A.vx - A.w * ray, vay = A.vy + A.w * rax, vbx = B.vx - B.w * rby, vby = B.vy + B.w * rbx;
      return [vbx - vax, vby - vay] as const;
    };
    const [rvx, rvy] = velocity();
    const vn = rvx * nx + rvy * ny;
    let j = 0, jt = 0;
    if (vn < 0) {
      const rna = rax * ny - ray * nx, rnb = rbx * ny - rby * nx;
      j = -(1 + (vn < -1.5 ? CAR_RESTITUTION : 0)) * vn / (1 / A.m + 1 / B.m + rna * rna / A.inertia + rnb * rnb / B.inertia);
      apply(A, -j * nx, -j * ny, rax, ray); apply(B, j * nx, j * ny, rbx, rby);
      const [tvx, tvy] = velocity();
      const tx = -ny, ty = nx, vt = tvx * tx + tvy * ty;
      const rta = rax * ty - ray * tx, rtb = rbx * ty - rby * tx;
      jt = clamp(-vt / (1 / A.m + 1 / B.m + rta * rta / A.inertia + rtb * rtb / B.inertia), -CAR_FRICTION * j, CAR_FRICTION * j);
      apply(A, -jt * tx, -jt * ty, rax, ray); apply(B, jt * tx, jt * ty, rbx, rby);
    }
    // Back to each car's own road frame.
    const store = (car: DriveCar, body: Body, rotate: number, x0: number, y0: number) => {
      const rc = cos(-rotate), rs = sin(-rotate);
      const vx = body.vx * rc - body.vy * rs, vy = body.vx * rs + body.vy * rc;
      const c = cos(car.psi), s = sin(car.psi);
      car.u = vx * c + vy * s; car.v = -vx * s + vy * c; car.r = body.w;
      const dx = body.x - x0, dy = body.y - y0;
      const along = dx * rc - dy * rs, across = dx * rs + dy * rc;
      const kappa = courseCurvature(this.course, car.s);
      car.s += along / Math.max(0.2, 1 - kappa * car.d); car.d += across;
    };
    store(a, A, 0, ax0, ay0);
    store(b, B, turn, bx0, by0);
    const impulse = Math.sqrt(j * j + jt * jt);
    if (impulse <= 0) return;
    const local = (body: Body, car: DriveCar, rotate: number) => {
      const c = cos(car.psi + rotate), s = sin(car.psi + rotate);
      const rx = px - body.x, ry = py - body.y;
      return [rx * c + ry * s, -rx * s + ry * c] as const;
    };
    const [axb, ayb] = local(A, a, 0), [bxb, byb] = local(B, b, turn);
    const sA = a.s + px, dA = py;
    if (impulse / A.m > 1.2) { this.#event('car', a, b.slot, sA, dA, impulse / A.m, 0, 0); this.#event('car', b, a.slot, sA, dA, impulse / B.m, 0, 0); }
    this.#impact(a, impulse / A.m, axb, ayb, sA, dA);
    this.#impact(b, impulse / B.m, bxb, byb, sA, dA);
  }

  /** The car as contact version 2 sees it, in a road frame turned by `rotate` from its own. */
  #rigid(car: DriveCar, x: number, y: number, rotate: number): Rigid {
    const spec = this.specs[car.slot]!, c = cos(car.psi + rotate), s = sin(car.psi + rotate);
    const outline = this.#outlines[car.slot] ??= carOutline(spec.halfLength, spec.halfWidth, car.body!.crush);
    return { x, y, c, s, vx: car.u * c - car.v * s, vy: car.u * s + car.v * c, w: car.r, im: 1 / spec.mass, ii: 1 / spec.inertia, outline };
  }

  /** What a contact does to one car: folded metal, damage, worn mounts, and its events. (jx, jy) is the impulse it took
   * and (nx, ny) the unit push into its body, in `body`'s frame; `energy` its share of the folding. Returns how far the
   * contact face gave way (m). */
  #hit(car: DriveCar, body: Rigid, impulse: Impulse, width: number, jx: number, jy: number, nx: number, ny: number, energy: number,
    kind: 'wall' | 'car' | 'prop', other: number, s: number, d: number, vs: number, vd: number, from?: number): number {
    const spec = this.specs[car.slot]!, deltaV = Math.sqrt(jx * jx + jy * jy) * body.im * (kind === 'wall' ? RAIL_SEVERITY : 1);
    if (kind === 'prop' || deltaV > 1.2) this.#event(kind, car, other, s, d, deltaV, vs, vd);
    if (car.status === DriveStatus.Finished) return 0;
    const rx = impulse.px - body.x, ry = impulse.py - body.y;
    const x = rx * body.c + ry * body.s, y = -rx * body.s + ry * body.c;
    const ix = nx * body.c + ny * body.s, iy = -nx * body.s + ny * body.c;
    let gave = 0;
    if (kind === 'wall' && impulse.sliding > 6) {
      this.#event('scrape', car, other, s, d, impulse.sliding, 0, 0);
      // Grinding along the rail wears the side panels, in proportion to how hard the car leans on it.
      const wear = spec.toughness * 0.0003 * impulse.sliding * clamp(impulse.normal * body.im / 0.05, 0, 1);
      addDamage(car.damage, wear, clamp(x / spec.halfLength, -1, 1), clamp(y / spec.halfWidth, -1, 1));
      loadParts(car.body!, wear, x, y, ix, iy, { front: spec.cgToFront, rear: spec.cgToRear });
    }
    let points = impactPoints(deltaV, spec.toughness, from);
    if (points > 0) {
      // Bumpers and panels spring back from anything below the damage threshold, and take that much out of a harder hit.
      const spring = (from ?? 6) / deltaV;
      const { gained, excess } = crushBody(car.body!.crush, spec.halfLength, spec.halfWidth, { ix, iy, x, y, width, energy: energy * spec.toughness * (1 - spring * spring) });
      gave = gained; points += excess / CABIN_STRENGTH;
      if (gave > 0) this.#outlines[car.slot] = undefined;
      addDamage(car.damage, points, clamp(x / spec.halfLength, -1, 1), clamp(y / spec.halfWidth, -1, 1));
      loadParts(car.body!, points, x, y, ix, iy, { front: spec.cgToFront, rear: spec.cgToRear });
    }
    this.#settle(car, s, d);
    return gave;
  }

  /** Report the panels whose mounts have just let go, and a car damaged past its limit. */
  #settle(car: DriveCar, s: number, d: number): void {
    const { loosened, broken } = settleParts(car.body!, car.detached);
    if (loosened || broken) {
      car.detached += broken;
      const c = cos(car.psi), n = sin(car.psi), vs = car.u * c - car.v * n, vd = car.u * n + car.v * c, speed = Math.sqrt(car.u * car.u + car.v * car.v);
      for (const [mask, kind] of [[loosened, 'loose'], [broken, 'part']] as const) {
        for (let bit = 0; bit < 31; bit++) if (Math.floor(mask / 2 ** bit) % 2 === 1) this.#event(kind, car, bit, s, d, speed, vs, vd);
      }
    }
    if (car.status === DriveStatus.Racing && car.damage.total >= DAMAGE_LIMIT) {
      car.status = DriveStatus.Wrecked; car.wreckTick = this.tick; car.boosting = false;
      this.#event('wreck', car, -1, car.s, car.d, car.damage.total, 0, 0);
    }
  }

  /** Guard rails against the car's outline: the points that reach furthest past the rail share the contact. */
  #hitWalls(car: DriveCar): void {
    const spec = this.specs[car.slot]!, c = cos(car.psi), s = sin(car.psi);
    for (let pass = 0; pass < 2; pass++) {
      const kappa = courseCurvature(this.course, car.s), stretch = Math.max(0.2, 1 - kappa * car.d);
      const extentX = spec.halfLength * Math.abs(c) + spec.halfWidth * Math.abs(s), extentY = spec.halfLength * Math.abs(s) + spec.halfWidth * Math.abs(c);
      const span = extentX / stretch;
      if (!mayReachRail(this.course, car.s - span, car.s + span, Math.abs(car.d) + extentY + Math.abs(kappa) * extentX * extentX / 2)) return;
      const body = this.#rigid(car, 0, 0, 0);
      const past: { x: number; y: number; side: number; depth: number }[] = [];
      let deepest = 0, side = 0, hitX = 0;
      for (const [px, py] of body.outline.points) {
        const x = px * c - py * s, y = px * s + py * c, lateral = car.d + y - kappa * x * x / 2;
        const rail = sampleCourse(this.course, car.s + x / stretch).halfWidth + this.course.railOffset;
        const at = lateral > 0 ? 1 : -1, depth = at * lateral - rail;
        past.push({ x, y, side: at, depth });
        if (depth > deepest) { deepest = depth; side = at; hitX = x; }
      }
      if (deepest === 0) return;
      car.wall = true;
      const turn = kappa * hitX, nx = side * sin(turn), ny = -side * cos(turn);
      // Everything about flush with the deepest point meets the rail with it.
      const slack = 0.05 + 0.006 * clamp(-(body.vx * nx + body.vy * ny), 0, 25);
      let first = Infinity, last = -Infinity, firstY = 0, lastY = 0;
      for (const point of past) if (point.side === side && point.depth >= deepest - slack) {
        if (point.x < first) { first = point.x; firstY = point.y; }
        if (point.x > last) { last = point.x; lastY = point.y; }
      }
      const width = last - first;
      const contact: Contact = { nx: -nx, ny: -ny, depth: deepest, width, points: width < 0.05 ? [[(first + last) / 2, (firstY + lastY) / 2]] : [[first, firstY], [last, lastY]] };
      const rail: Rigid = { x: 0, y: 0, c: 1, s: 0, vx: 0, vy: 0, w: 0, im: 0, ii: 0, outline: body.outline };
      const impulse = resolveContact(body, rail, contact, { ...RAIL_SURFACE, friction: RAIL_SURFACE.friction * spec.railFriction });
      let gave = 0;
      if (impulse) {
        car.u = body.vx * c + body.vy * s; car.v = -body.vx * s + body.vy * c; car.r = body.w;
        gave = this.#hit(car, body, impulse, width, -impulse.x, -impulse.y, nx, ny, impulse.folded * RAIL_CRUSH_SHARE, 'wall', -1,
          car.s + impulse.px, car.d + impulse.py, -impulse.x * body.im, -impulse.y * body.im, RAIL_DAMAGE_FROM);
      }
      // Push out along the wall normal, less the metal that has just folded away.
      const out = Math.max(0, deepest - gave);
      car.d += ny * out; car.s += nx * out / stretch;
    }
  }

  #hitCars(a: DriveCar, b: DriveCar, gap: number): void {
    const sa = this.specs[a.slot]!, sb = this.specs[b.slot]!;
    const turn = courseHeading(this.course, a.s + gap) - courseHeading(this.course, a.s);
    const kappa = Math.abs(gap) > 1e-6 ? turn / gap : courseCurvature(this.course, a.s);
    // The centre line between them is an arc: chord, then B's offset along its own normal.
    const half = turn / 2, chord = Math.abs(kappa) > 1e-6 ? 2 * sin(half) / kappa : gap;
    const x = chord * cos(half) - b.d * sin(turn), y = chord * sin(half) + b.d * cos(turn);
    const range = Math.sqrt(sa.halfLength * sa.halfLength + sa.halfWidth * sa.halfWidth) + Math.sqrt(sb.halfLength * sb.halfLength + sb.halfWidth * sb.halfWidth);
    if (x * x + (y - a.d) * (y - a.d) > range * range) return;
    const A = this.#rigid(a, 0, a.d, 0), B = this.#rigid(b, x, y, turn), contact = findContact(A, B, DT);
    if (!contact) return;
    a.contact = b.contact = true;
    const { nx, ny } = contact, impulse = resolveContact(A, B, contact, CAR_SURFACE);
    let gave = 0;
    if (impulse) {
      // The softer face folds further: both feel the same force.
      const softA = compliance(-nx * A.c - ny * A.s, nx * A.s - ny * A.c), softB = compliance(nx * B.c + ny * B.s, -nx * B.s + ny * B.c);
      const share = softA / (softA + softB), s = a.s + impulse.px, d = impulse.py;
      for (const [car, body] of [[a, A], [b, B]] as const) { car.u = body.vx * body.c + body.vy * body.s; car.v = -body.vx * body.s + body.vy * body.c; car.r = body.w; }
      gave = this.#hit(a, A, impulse, contact.width, -impulse.x, -impulse.y, -nx, -ny, impulse.folded * share, 'car', b.slot, s, d, -impulse.x * A.im, -impulse.y * A.im)
        + this.#hit(b, B, impulse, contact.width, impulse.x, impulse.y, nx, ny, impulse.folded * (1 - share), 'car', a.slot, s, d, impulse.x * B.im, impulse.y * B.im);
    }
    // Part what overlap the folded metal leaves, in proportion to the cars' inverse masses.
    const push = Math.max(0, contact.depth - gave - 0.005) * 0.85, part = A.im / (A.im + B.im);
    const move = (car: DriveCar, dx: number, dy: number, rotate: number) => {
      const rc = cos(rotate), rs = sin(rotate), bend = courseCurvature(this.course, car.s);
      car.s += (dx * rc + dy * rs) / Math.max(0.2, 1 - bend * car.d); car.d += -dx * rs + dy * rc;
    };
    move(a, -nx * push * part, -ny * push * part, 0);
    move(b, nx * push * (1 - part), ny * push * (1 - part), turn);
  }

  /** Breakaway props: the car hits the post's mass, then drags on its mounting at the contact point until it snaps. */
  #hitProps(car: DriveCar): void {
    for (let index = 0; index < this.props.length; index++) {
      const prop = this.props[index]!;
      if (prop.kind === 'oil' || (this.broken & (1 << index)) !== 0) continue;
      const gap = courseGap(this.course, car.s, prop.s);
      if (Math.abs(gap) > BREAKAWAY_REACH || Math.abs(prop.d - car.d) > 4) continue;
      const mounting = PROP_BODY[prop.kind], A = this.#rigid(car, 0, car.d, 0);
      const P: Rigid = { x: gap, y: prop.d, c: 1, s: 0, vx: 0, vy: 0, w: 0, im: 1 / mounting.mass, ii: 0, outline: boxOutline(prop.halfLength, prop.halfWidth) };
      const contact = findContact(A, P, DT), impulse = contact && resolveContact(A, P, contact, PROP_SURFACE);
      if (!contact || !impulse) continue;
      const rx = impulse.px - A.x, ry = impulse.py - A.y, vx = A.vx - A.w * ry, vy = A.vy + A.w * rx, speed = Math.sqrt(vx * vx + vy * vy);
      let jx = -impulse.x, jy = -impulse.y;
      if (speed > 0.1) {
        // Never more than stops half the motion of the metal pulling on it.
        const ux = vx / speed, uy = vy / speed, arm = rx * uy - ry * ux;
        const snap = Math.min(mounting.anchor, 0.5 * speed / (A.im + arm * arm * A.ii));
        A.vx -= snap * ux * A.im; A.vy -= snap * uy * A.im; A.w -= snap * arm * A.ii;
        jx -= snap * ux; jy -= snap * uy;
      }
      car.u = A.vx * A.c + A.vy * A.s; car.v = -A.vx * A.s + A.vy * A.c; car.r = A.w;
      this.broken += 2 ** index;
      this.propVelocity[index] = [P.vx, P.vy];
      this.#hit(car, A, impulse, contact.width, jx, jy, -contact.nx, -contact.ny, impulse.folded * PROP_CRUSH_SHARE, 'prop', index, car.s + impulse.px, impulse.py, P.vx, P.vy);
    }
  }

  /** Breakaway props snap off on first contact and fly with the momentum they took. */
  #props(car: DriveCar): void {
    for (let index = 0; index < this.props.length; index++) {
      const prop = this.props[index]!;
      if (prop.kind === 'oil' || (this.broken & (1 << index)) !== 0) continue;
      const gap = courseGap(this.course, car.s, prop.s);
      if (Math.abs(gap) > BREAKAWAY_REACH || Math.abs(prop.d - car.d) > 4) continue;
      const spec = this.specs[car.slot]!, mounting = PROP_BODY[prop.kind];
      const c = cos(car.psi), s = sin(car.psi);
      const A: Body = { x: 0, y: car.d, heading: car.psi, vx: car.u * c - car.v * s, vy: car.u * s + car.v * c, w: car.r,
        m: spec.mass, inertia: spec.inertia, hl: spec.halfLength, hw: spec.halfWidth };
      const P: Body = { x: gap, y: prop.d, heading: 0, vx: 0, vy: 0, w: 0, m: mounting.mass, inertia: 1e9, hl: prop.halfLength, hw: prop.halfWidth };
      const contact = collideBoxes(A, P);
      if (!contact) continue;
      const { nx, ny, px, py } = contact;
      const rx = px - A.x, ry = py - A.y;
      const vn = -((A.vx - A.w * ry) * nx + (A.vy + A.w * rx) * ny);
      if (vn >= 0) continue;
      const rn = rx * ny - ry * nx;
      const j = -(1.15) * vn / (1 / A.m + 1 / P.m + rn * rn / A.inertia);
      apply(A, -j * nx, -j * ny, rx, ry);
      // The mounting snaps: a further impulse against the car's motion, never more than it has.
      const speed = Math.sqrt(A.vx * A.vx + A.vy * A.vy);
      if (speed > 0.1) {
        const snap = Math.min(mounting.anchor, speed * A.m * 0.5);
        A.vx -= snap * A.vx / speed / A.m; A.vy -= snap * A.vy / speed / A.m;
      }
      car.u = A.vx * c + A.vy * s; car.v = -A.vx * s + A.vy * c; car.r = A.w;
      this.broken += 2 ** index;
      this.propVelocity[index] = [j * nx / P.m, j * ny / P.m];
      const bodyX = rx * c + ry * s, bodyY = -rx * s + ry * c;
      const deltaV = (j + mounting.anchor) / A.m;
      this.#event('prop', car, index, car.s + px, py, deltaV, j * nx / P.m, j * ny / P.m);
      this.#impact(car, deltaV, bodyX, bodyY, car.s + px, py);
    }
  }
}

function apply(body: Body, jx: number, jy: number, rx: number, ry: number): void {
  body.vx += jx / body.m; body.vy += jy / body.m; body.w += (rx * jy - ry * jx) / body.inertia;
}

/** Separating-axis test for two boxes. Returns the normal from A to B, the depth and a contact point. */
export function collideBoxes(A: Body, B: Body): { nx: number; ny: number; depth: number; px: number; py: number } | null {
  const ca = cos(A.heading), sa = sin(A.heading), cb = cos(B.heading), sb = sin(B.heading);
  const dx = B.x - A.x, dy = B.y - A.y;
  let best = Infinity, nx = 0, ny = 0, owner = 0;
  const axis = (x: number, y: number, radiusA: number, radiusB: number, who: number): boolean => {
    const distance = dx * x + dy * y;
    const overlap = radiusA + radiusB - Math.abs(distance);
    if (overlap <= 0) return false;
    if (overlap < best) { best = overlap; owner = who; nx = distance < 0 ? -x : x; ny = distance < 0 ? -y : y; }
    return true;
  };
  // The two longitudinal axes have dot product 'along', and either longitudinal axis
  // dotted with the other transverse one has magnitude 'across'. The polynomial
  // sine and cosine need not have exact unit norm, so retain the self projections.
  const along = Math.abs(ca * cb + sa * sb), across = Math.abs(ca * sb - sa * cb);
  const normA = ca * ca + sa * sa;
  if (!axis(ca, sa, A.hl * normA, B.hl * along + B.hw * across, 0)
    || !axis(-sa, ca, A.hw * normA, B.hl * across + B.hw * along, 0)) return null;
  const normB = cb * cb + sb * sb;
  if (!axis(cb, sb, A.hl * along + A.hw * across, B.hl * normB, 1)
    || !axis(-sb, cb, A.hl * across + A.hw * along, B.hw * normB, 1)) return null;
  // The contact is the incident box's deepest corner (or the middle of its deepest edge).
  const incident = owner === 0 ? B : A, direction = owner === 0 ? -1 : 1;
  const ci = owner === 0 ? cb : ca, si = owner === 0 ? sb : sa;
  let deepest = -Infinity, second = -Infinity, p1x = 0, p1y = 0, p2x = 0, p2y = 0;
  for (const [fx, fy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    const vx = incident.x + fx * incident.hl * ci - fy * incident.hw * si;
    const vy = incident.y + fx * incident.hl * si + fy * incident.hw * ci;
    const depth = direction * (vx * nx + vy * ny);
    if (depth > deepest) { second = deepest; p2x = p1x; p2y = p1y; deepest = depth; p1x = vx; p1y = vy; }
    else if (depth > second) { second = depth; p2x = vx; p2y = vy; }
  }
  const flat = deepest - second < 0.06;
  return { nx, ny, depth: best, px: flat ? (p1x + p2x) / 2 : p1x, py: flat ? (p1y + p2y) / 2 : p1y };
}

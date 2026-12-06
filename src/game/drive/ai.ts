import { CONTROL } from '../rules';
import { courseFirst, courseGap, courseHeading, courseLast, sampleCourse, type DriveCourse } from './course';
import { atan2, clamp, cos, sin } from './dmath';
import { damageEffects } from './damage';
import { DRIFT_BEND, DRIVE_HZ, DriveStatus, roadWheel, steerTick, steeringCurvature, type DriveCar, type DriveRace } from './race';
import type { VehicleSpec } from './vehicle';

/** Practice and story AI. It reads the race and returns the same six control
 * bits a human presses; it never edits the simulation. Each driver follows a
 * minimum-curvature racing line at a grip-limited speed, steers by pure
 * pursuit, overtakes around traffic and reverses out of a jam.
 */
export interface DriverSkill {
  /** Share of the tyres' cornering limit the driver dares to use. */
  readonly corner: number;
  /** Braking effort as a share of the limit. */
  readonly brake: number;
  /** Racing-line offset (m) that spreads the field across the road. */
  readonly lane: number;
  /** Boost when this much energy is banked; above 1000, never. A burst's speed
   * coasts down slowly, so long bursts gain far more than short ones and better
   * drivers wait longer. */
  readonly boostAt: number;
  /** Drifts through bends to charge the turbo when the car has drift charge. */
  readonly drift: boolean;
  /** How the driver races the cars around it; NEUTRAL_STYLE when absent. */
  readonly style?: DriverStyle;
  /** Steering by eye and keys, as a driver new to fast roads steers; absent, the planner's predictive wheel control. */
  readonly hands?: Hands;
}
/** A driver who steers by eye: it sees the road `delay` ticks late, aims `preview` seconds up the road at its chosen
 * line (never nearer than `near` metres), presses a key once the nose points `press` rad away from that aim and lets go when it points back within
 * `release`, each press held at least `minPress` ticks. It knows nothing of how the wheel winds on, so it saws at the
 * wheel and the car weaves, most on narrow, twisting roads: the way a naive keyboard player drives. */
export interface Hands { readonly delay: number; readonly preview: number; readonly near: number; readonly press: number; readonly release: number; readonly minPress: number }
/** Racecraft: how a driver races the cars around it. Every value is 0–1. The story's drivers have their own
 * (drivers.ts); everyone else is NEUTRAL_STYLE. */
export interface DriverStyle {
  /** Chance of covering the inside of the next bend when a car attacks from behind: one move, held to the bend. */
  readonly defend: number;
  /** Fighting alongside into a bend: how much later the driver brakes, and how early it pulls out to pass. */
  readonly attack: number;
  /** Steadiness with a car close behind: low composure multiplies the driver's mistakes under pressure. */
  readonly composure: number;
  /** Chance per braking bend of a small error: braking late and running wide, missing the apex, or lifting early. */
  readonly error: number;
}
export const NEUTRAL_STYLE: DriverStyle = { defend: 0.5, attack: 0.5, composure: 0.7, error: 0.012 };
/** Skill levels, set by their race pace on a clear road: alone at Hakone a club driver takes 2:51, a pro 2:46 and
 * an ace 2:44 in a stock car. Since the car's traction control and ABS leave the tyres their cornering grip
 * (2026-11-13), a driver who brakes into a bend can no longer slide through it on the rear tyres, and the planner
 * brakes for it sooner (`reachSpeed`): at the earlier 0.82/0.88/0.93 corner shares the drivers lost 3.8, 2.7 and
 * 1.3 s there, while the keyboard reference drivers lost under 1.3 s and now shove past them through traffic (a
 * stock rookie podiumed the story's opening night 98 times in 100). These shares restore each level's Hakone pace. */
export const DRIVER_SKILLS = {
  club: { corner: 0.87, brake: 0.72, lane: 0, boostAt: 1001, drift: false },
  pro: { corner: 0.92, brake: 0.84, lane: 0, boostAt: 850, drift: false },
  ace: { corner: 0.95, brake: 0.88, lane: 0, boostAt: 950, drift: true },
} as const satisfies Record<string, DriverSkill>;

export interface RacingLine {
  readonly offset: Float64Array; readonly curvature: Float64Array; readonly step: number; readonly count: number; readonly periodic: boolean;
  /** Where the line begins: 0 on a lap, before the start line on an Arcade road's lead-in. */
  readonly first: number;
}
const lines = new WeakMap<DriveCourse, RacingLine>();

/** Minimum-curvature line: relax the lateral offset towards d'' = −κ within the road, coarse to fine. */
export function racingLine(course: DriveCourse): RacingLine {
  const cached = lines.get(course); if (cached) return cached;
  const count = course.stations.length - 1, periodic = course.topology === 'circuit';
  const first = periodic ? 0 : courseFirst(course), step = (periodic ? course.lapLength : courseLast(course) - first) / count;
  const kappa = new Float64Array(count), limit = new Float64Array(count), offset = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    kappa[i] = (course.heading[i + 1]! - course.heading[i]!) / (course.stations[i + 1]! - course.stations[i]!);
    limit[i] = Math.max(0, Math.min(course.halfWidth[i]!, course.halfWidth[i + 1]!) - 1.05);
  }
  const at = (array: Float64Array, i: number) => periodic ? array[((i % count) + count) % count]! : array[clamp(i, 0, count - 1)]!;
  const bendTerm = new Float64Array(count);
  const left = new Int32Array(count), right = new Int32Array(count);
  for (const stride of [32, 16, 8, 4, 2, 1]) {
    const start = periodic ? 0 : stride, end = periodic ? count : count - stride;
    // The neighbours and road curvature stay fixed through all 60 sweeps at this stride.
    for (let i = start; i < end; i++) {
      left[i] = periodic ? ((i - stride) % count + count) % count : i - stride;
      right[i] = periodic ? (i + stride) % count : i + stride;
      let bend = 0;
      for (let k = -stride; k < stride; k++) bend += at(kappa, i + k);
      bendTerm[i] = bend * step * step * stride / 2;
    }
    for (let sweep = 0; sweep < 60; sweep++) for (let i = start; i < end; i++) {
      const target = (offset[left[i]!]! + offset[right[i]!]! + bendTerm[i]!) / 2;
      offset[i] = clamp(target, -limit[i]!, limit[i]!);
    }
  }
  // Planning curvature: the line's, but never much below the road's own over a few metres,
  // because a car cannot hold the ideal line exactly through a hairpin.
  const curvature = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    let line = 0, road = 0;
    for (let k = -1; k <= 1; k++) {
      const j = i + k, bend = at(kappa, j);
      line += bend / Math.max(0.3, 1 - bend * at(offset, j)) + (at(offset, j + 1) - 2 * at(offset, j) + at(offset, j - 1)) / (step * step);
      road += bend;
    }
    curvature[i] = Math.max(Math.abs(line), 0.8 * Math.abs(road)) / 3;
  }
  const line = { offset, curvature, step, count, periodic, first };
  lines.set(course, line);
  return line;
}

/** Distance from the line's first station, within a lap or along a sprint's road. */
function linePosition(line: RacingLine, course: DriveCourse, s: number): number {
  return course.topology === 'sprint' ? clamp(s - line.first, 0, line.step * line.count) : s - course.lapLength * Math.floor(s / course.lapLength);
}
export function lineIndex(line: RacingLine, course: DriveCourse, s: number): number {
  return Math.min(line.count - 1, Math.floor(linePosition(line, course, s) / line.step));
}
export function lineOffset(line: RacingLine, course: DriveCourse, s: number): number {
  const exact = linePosition(line, course, s) / line.step, i = Math.min(line.count - 1, Math.floor(exact)), t = exact - i;
  const next = line.periodic ? (i + 1) % line.count : Math.min(i + 1, line.count - 1);
  return line.offset[i]! + (line.offset[next]! - line.offset[i]!) * t;
}

/** Fastest speed the driver allows through a path curvature, with downforce. */
export function cornerSpeed(spec: VehicleSpec, mu: number, kappa: number): number {
  const k = Math.abs(kappa), grip = mu * 9.81;
  const denominator = k - grip * spec.downforce / 5184;
  return denominator <= 1e-6 ? 200 : Math.sqrt(grip / denominator);
}

// A driver's braking horizons overlap as the car moves. Each cached station
// transition also checks both numerical operands, so collisions in this small
// table and edits to the racing line can only cause a fresh calculation.
const BRAKE_STATIONS = 128;
interface BrakeCells {
  keys: number[]; curvature: Float64Array; downstream: Float64Array; allowed: Float64Array;
}
function newCells(): BrakeCells {
  return { keys: [], curvature: new Float64Array(BRAKE_STATIONS).fill(NaN), downstream: new Float64Array(BRAKE_STATIONS), allowed: new Float64Array(BRAKE_STATIONS) };
}

/** The fastest speed (m/s) from which the car can still slow for every bend within braking reach, on a path whose
 * curvature (1/m) `ahead` metres up the road is `curvature(ahead)`. `grip` is the tyres' friction on this surface,
 * `corner` the share of it the driver uses in a bend and `effort` the share of the braking they dare. Braking shares
 * the tyres' grip with cornering and must leave the rear axle its load, as the car's ABS and cornering brake control
 * do (race.ts), so the driver slows for a tightening bend before it, on what its first part leaves. */
export function reachSpeed(spec: VehicleSpec, grip: number, corner: number, effort: number, speed: number, step: number, curvature: (ahead: number) => number): number {
  return brakingSpeed(spec, grip, corner, effort, speed, step, curvature);
}

function brakingSpeed(spec: VehicleSpec, grip: number, corner: number, effort: number, speed: number, step: number, curvature: (ahead: number) => number, cells?: BrakeCells, station = 0): number {
  const mu = grip * corner, air = (v: number) => 1 + spec.downforce * v * v / 5184, drag = (v: number) => spec.drag * v * v / spec.mass;
  const reach = speed * speed / (2 * (0.78 * mu * 9.81 * air(speed * 0.7) + drag(speed * 0.7)) * effort) * 1.5 + speed * 0.3 + 10;
  // The driver reacts a fifth of a second late: the speed that matters is the one allowed that far ahead.
  const react = speed * 0.2;
  const nonnegativeBraking = grip > 0 && effort >= 0 && step > 0 && spec.drag >= 0 && spec.mass > 0 && spec.cgHeight > 0;
  if (cells) {
    // These are every driver, vehicle and surface parameter in the station transition.
    const keys = [grip, corner, effort, step, spec.downforce, spec.drag, spec.mass, spec.cgToFront, spec.cgHeight, spec.boostTopSpeed];
    if (keys.some((value, i) => !Object.is(cells.keys[i], value))) { cells.curvature.fill(NaN); cells.keys = keys; }
  }
  let allowed = spec.boostTopSpeed, target = allowed;
  for (let j = Math.ceil(reach / step); j >= 0; j--) {
    const kappa = Math.abs(curvature(j * step));
    const cell = (station + j) & (BRAKE_STATIONS - 1);
    const downstream = allowed;
    if (cells && cells.curvature[cell] === kappa && Object.is(cells.downstream[cell], allowed)) {
      allowed = cells.allowed[cell]!;
    } else {
      const limit = Math.min(cornerSpeed(spec, mu, kappa), spec.boostTopSpeed);
      if (nonnegativeBraking && limit <= allowed) {
        // Braking over a positive distance can only raise the speed allowed by the downstream station.
        // The current corner or top-speed limit already binds.
        allowed = limit;
      } else {
        const aero = air(allowed), lateral = allowed * allowed * kappa, budget = mu * 9.81 * aero;
        const stable = Math.max(3, spec.cgToFront / spec.cgHeight * (9.81 * aero - lateral / (0.85 * 1.06 * grip)));
        const brake = (Math.min(0.78 * Math.sqrt(Math.max(0, budget * budget - lateral * lateral)), stable) + drag(allowed)) * effort;
        allowed = Math.min(limit, Math.sqrt(allowed * allowed + 2 * brake * step));
      }
      if (cells) { cells.curvature[cell] = kappa; cells.downstream[cell] = downstream; cells.allowed[cell] = allowed; }
    }
    if (j * step <= react + step && allowed < target) target = allowed;
  }
  return target;
}

/** Neutral unwinds toward zero. A held left key always lands at or to its left, and a held right key at or to
 * its right. Preserve the left, neutral, right tie order while sampling bends only for keys that can win. */
export function steeringInput(course: DriveCourse, spec: VehicleSpec, car: DriveCar, desired: number): number {
  const neutral = steerTick(car.steer, 0, car.u), neutralError = Math.abs(neutral - desired);
  const moving = Math.sqrt(car.u * car.u + car.v * car.v);
  const error = (aim: number) => {
    const bend = roadWheel(course, spec, car, aim, moving);
    return Math.abs(steerTick(car.steer, aim, car.u, bend) - desired);
  };
  let rightError = Infinity;
  if (desired > neutral) {
    rightError = error(1);
    if (rightError < neutralError - 1e-9) return CONTROL.right;
  }
  const leftError = error(-1);
  if (neutralError < leftError - 1e-9) return 0;
  return rightError < leftError - 1e-9 ? CONTROL.right : CONTROL.left;
}

/** Racecraft state: the bend the driver is braking for (and any mistake it makes there) and a defensive move. */
const enum Mistake { None = 0, Late = 1, Early = 2 }
interface Bend { readonly s: number; readonly mistake: Mistake; readonly severity: number }
interface Defence { readonly side: number; readonly attacker: number; readonly until: number }
interface Memory {
  braking: BrakeCells; stuckTicks: number; reverseTicks: number; reverseSteer: number; offset: number;
  /** 0 alone, rising to 1 with a car on the bumper; eases off over a couple of seconds. */
  pressure: number; bend: Bend | null; defence: Defence | null;
  /** No new defensive move before this tick: a defence, or a choice not to defend, holds a while. */
  calm: number;
  /** Steering by eye (`Hands`): the car as the driver last saw it, oldest first, the key held and for how long. */
  seen: { s: number; d: number; psi: number; u: number }[]; key: number; held: number;
  /** Ticks a car has sat on this one's bumper (by-eye drivers wave it through after `YIELD_AFTER`). */
  heldUp: number;
}
/** How fast (m/s) a driver moves off the racing line for traffic, and back. The
 * wheel winds on slowly at speed, so a sudden swerve would overshoot into a rail;
 * at 5 m/s a quicker car stayed boxed in behind the pack. */
const MOVE_OVER = 8;
/** A bend sharper than this (1/m) has an inside worth covering. */
const DEFEND_BEND = 1 / 250;
/** Ticks after a defence (or a choice not to defend) before the driver considers another. */
const DEFEND_REST = 90;
/** A defender covers the inside but leaves this much of the usable road (m) to the edge: no room for a car there, and
 * no risk of running onto the verge on the way over. */
const DEFEND_ROOM = 1.2;
/** Ticks a quicker car sits within 12 m behind a by-eye driver before it moves aside to let it by. */
const YIELD_AFTER = 90;
/** Deterministic per-race dice: the race's seed, the driver, a place on the road and a purpose. */
function dice(seed: number, slot: number, place: number, purpose: number): number {
  let h = (Math.imul(seed, 374761393) + Math.imul(slot + 1, 668265263) + Math.imul(place, 2246822519) + Math.imul(purpose, 3266489917)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The key a driver steering by eye presses this tick (`Hands`), aiming at `lane` across the road. */
function byEye(memory: Memory, hands: Hands, course: DriveCourse, lane: number): number {
  const seen = memory.seen[0]!, distance = clamp(Math.max(0, seen.u) * hands.preview, hands.near, 90);
  const turn = courseHeading(course, seen.s + distance) - courseHeading(course, seen.s), kappa = turn / distance, half = turn / 2;
  const chord = Math.abs(kappa) > 1e-6 ? 2 * sin(half) / kappa : distance;
  const tx = chord * cos(half) - lane * sin(turn), ty = chord * sin(half) + lane * cos(turn) - seen.d;
  const c = cos(seen.psi), s = sin(seen.psi);
  const angle = atan2(-tx * s + ty * c, tx * c + ty * s);
  memory.held++;
  if (memory.key !== 0) {
    if (memory.held >= hands.minPress && angle * memory.key < hands.release) { memory.key = 0; memory.held = 0; }
  } else if (memory.held >= 1 && Math.abs(angle) > hands.press) { memory.key = angle > 0 ? 1 : -1; memory.held = 0; }
  return memory.key > 0 ? CONTROL.right : memory.key < 0 ? CONTROL.left : 0;
}

export class DriveAI {
  readonly #memory = new Map<number, Memory>();
  readonly #skills: readonly DriverSkill[];
  readonly #seed: number;
  /** Each driver's latest target speed (m/s), for tuning tools. */
  readonly targets = new Map<number, number>();
  /** Racecraft each driver showed this race, for tests and tuning tools: mistakes made, moves to defend. */
  readonly craft = new Map<number, { late: number; early: number; defended: number }>();
  /** `seed` varies the drivers' mistakes and defensive choices from one race to the next; the same seed and the same
   * race give the same decisions (a replay records the controls either way). */
  constructor(skills: readonly DriverSkill[], seed = 0) { this.#skills = skills; this.#seed = seed >>> 0; }

  control(race: DriveRace, slot: number): number {
    const car = race.cars[slot]!;
    if (car.status !== DriveStatus.Racing || race.done) return 0;
    const course = race.course, spec = race.specs[slot]!, skill = this.#skills[slot] ?? DRIVER_SKILLS.club, style = skill.style ?? NEUTRAL_STYLE;
    const line = racingLine(course), memory = this.#memory.get(slot)
      ?? { braking: newCells(), stuckTicks: 0, reverseTicks: 0, reverseSteer: 0, offset: 0, pressure: 0, bend: null, defence: null, calm: 0, seen: [], key: 0, held: 0, heldUp: 0 };
    this.#memory.set(slot, memory);
    const craft = this.craft.get(slot) ?? { late: 0, early: 0, defended: 0 };
    this.craft.set(slot, craft);
    // Set back on the road by the marshals: drive on.
    if (race.events.some(event => event.kind === 'recover' && event.slot === slot)) {
      memory.stuckTicks = 0; memory.reverseTicks = 0; memory.bend = null; memory.defence = null;
      memory.seen.length = 0; memory.key = 0; memory.held = 0;
    }
    if (skill.hands) {
      memory.seen.push({ s: car.s, d: car.d, psi: car.psi, u: car.u });
      if (memory.seen.length > skill.hands.delay + 1) memory.seen.shift();
    }
    // Jammed against a wall or a wreck, or facing the wrong way: back out.
    if (memory.reverseTicks > 0) {
      memory.reverseTicks--;
      return CONTROL.brake | (memory.reverseSteer > 0 ? CONTROL.right : CONTROL.left);
    }
    const wrongWay = Math.abs(car.psi) > 1.9;
    if (race.tick > 60 && (car.u < 1.5 || wrongWay)) memory.stuckTicks++;
    else memory.stuckTicks = 0;
    if (memory.stuckTicks > 40) {
      memory.stuckTicks = 0; memory.reverseTicks = 36; memory.key = 0; memory.held = 0;
      // Reversing with the wheel turned swings the nose back towards the road's direction.
      memory.reverseSteer = car.psi > 0 ? 1 : -1;
      return CONTROL.brake;
    }
    const effects = damageEffects(car.damage, car.detached);
    const rain = race.weather(race.tick).rain;
    const mu = spec.grip * effects.grip * (rain ? spec.rainGrip : 1) * skill.corner;
    const speed = Math.max(car.u, 0);
    // Pressure: a car close behind and lined up, closing or on the bumper.
    let attacker: DriveCar | null = null, attackGap = Infinity;
    const reachBehind = Math.max(14, speed * 0.9);
    for (const other of race.cars) {
      if (other === car || other.status !== DriveStatus.Racing) continue;
      const gap = courseGap(course, other.s, car.s);
      if (gap <= 0 || gap > reachBehind || Math.abs(other.d - car.d) > 3) continue;
      if ((other.u > car.u + 0.5 || gap < 7) && gap < attackGap) { attacker = other; attackGap = gap; }
    }
    const squeeze = attacker ? 0.5 + 0.5 * clamp(1 - attackGap / reachBehind, 0, 1) : 0;
    if (skill.hands) memory.heldUp = attacker && attackGap < 12 ? memory.heldUp + 1 : Math.max(0, memory.heldUp - 2);
    memory.pressure += (squeeze - memory.pressure) * (squeeze > memory.pressure ? 0.25 : 0.02);
    // The bend to brake for: the sharpest point of the line within braking reach. Once per bend the driver may make a
    // small mistake, more often under pressure and the less composed it is: braking late and running wide (overcooked),
    // or lifting too early (over-cautious). It lasts until just past the apex.
    if (memory.bend && car.s > memory.bend.s + 10) memory.bend = null;
    const horizon = speed * speed / 24 + speed * 0.5 + 15;
    let apex = -1, sharpest = 0;
    for (let ahead = 0; ahead <= horizon; ahead += line.step) {
      const k = line.curvature[lineIndex(line, course, car.s + ahead)]!;
      if (k > sharpest) { sharpest = k; apex = ahead; }
    }
    if (apex >= 0 && cornerSpeed(spec, mu, sharpest) < Math.min(speed, spec.topSpeed) * 0.92 && (!memory.bend || Math.abs(car.s + apex - memory.bend.s) > 25)) {
      const station = Math.round((car.s + apex) / 5);
      const chance = style.error * (1 + 3 * memory.pressure * (1 - style.composure));
      let mistake = Mistake.None;
      if (dice(this.#seed, slot, station, 1) < chance) {
        const late = 0.5 + 0.4 * memory.pressure * (1 - style.composure);
        mistake = dice(this.#seed, slot, station, 2) < late ? Mistake.Late : Mistake.Early;
        if (mistake === Mistake.Late) craft.late++; else craft.early++;
      }
      memory.bend = { s: car.s + apex, mistake, severity: 0.5 + 0.5 * dice(this.#seed, slot, station, 3) };
    }
    const bend = memory.bend, severity = bend?.severity ?? 0;
    // Defend: a car attacking from behind, still in line and not yet committed to a side. One move, to the inside of
    // the next bend, made while there is time for it (8 m back and over a second from contact) and held until that bend
    // or until the attack is over: never back and forth, and never across a car that has already pulled out.
    if (memory.defence) {
      const threat = race.cars[memory.defence.attacker]!, gap = courseGap(course, threat.s, car.s);
      if (car.s > memory.defence.until || threat.status !== DriveStatus.Racing || gap > Math.max(25, speed * 1.4) || gap < -2) {
        memory.defence = null; memory.calm = race.tick + DEFEND_REST;
      }
    }
    const closing = attacker ? attacker.u - car.u : 0;
    // A driver steering by eye has its hands full keeping the car on the road: it never defends.
    if (!skill.hands && !memory.defence && attacker && attackGap >= 8 && (closing <= 0 || attackGap / closing >= 1.2) && Math.abs(attacker.d - car.d) < 1.2
      && race.tick >= memory.calm) {
      // The inside of a bend coming up.
      let side = 0, until = car.s;
      for (let ahead = 30; ahead <= 150; ahead += 5) {
        const k = sampleCourse(course, car.s + ahead).kappa;
        if (Math.abs(k) > DEFEND_BEND) { side = Math.sign(k); until = car.s + ahead + 20; break; }
      }
      // An attacker already leaning to that inside has it: concede rather than cross its nose.
      if ((attacker.d - car.d) * side > 0.6) side = 0;
      // One decision per attack and stretch of road.
      if (side !== 0) {
        if (dice(this.#seed, slot, Math.floor(until / 100), 4 + attacker.slot) < style.defend) { memory.defence = { side, attacker: attacker.slot, until }; craft.defended++; }
        else memory.calm = race.tick + DEFEND_REST;
      }
    }
    // Grinding along a rail at speed: lift until the tyres can pull the car off it.
    const road = sampleCourse(course, car.s);
    const railRoom = road.halfWidth + course.railOffset - spec.halfWidth - Math.abs(car.d);
    const lift = car.wall && railRoom < 0.3 && speed > 20;
    // Choose a line: the racing line, spread a little, moved over for traffic.
    let sharp = 0;
    for (let ahead = 0; ahead <= 15; ahead += line.step) sharp = Math.max(sharp, line.curvature[lineIndex(line, course, car.s + ahead)]!);
    const lookahead = clamp(Math.min(5 + speed * 0.36, 0.75 / Math.max(sharp, 1e-3)), 6, 30);
    // A driver steering by eye keeps to its own lane of the road, not a racing line.
    const racing = skill.hands ? 0 : lineOffset(line, course, car.s + lookahead);
    const width = Math.max(0.3, sampleCourse(course, car.s + lookahead).halfWidth - 1.15);
    let lateral = racing + skill.lane;
    if (memory.defence) lateral = racing + (memory.defence.side * Math.max(0, width - DEFEND_ROOM) - racing) * (0.6 + 0.4 * style.defend);
    // A by-eye driver held up long enough by a quicker car waves it through: over to the side away from it.
    if (skill.hands && attacker && memory.heldUp > YIELD_AFTER) lateral = (car.d >= attacker.d ? 1 : -1) * width;
    let blocked: DriveCar | null = null, blockedGap = Infinity;
    const window = Math.max(18, speed * 1.1) * (0.8 + 0.4 * style.attack);
    for (const other of race.cars) {
      if (other === car || !race.solid(other)) continue;
      const gap = courseGap(course, car.s, other.s);
      if (gap <= 0 || gap > window) continue;
      const closing = speed - Math.max(0, other.u), sideways = Math.abs(other.psi) > 0.5 || other.u < 8;
      if ((Math.abs(other.d - lateral) < 2.1 || Math.abs(other.d - car.d) < 2.0 || sideways && Math.abs(other.d - car.d) < 3.5)
        && (closing > -1 || gap < 9) && gap < blockedGap) { blocked = other; blockedGap = gap; }
    }
    // Pace: how much of the tyres the driver uses, and how hard it brakes, in this bend.
    let corner = skill.corner, effort = skill.brake;
    if (bend?.mistake === Mistake.Late) { corner = Math.min(1, skill.corner + 0.08 * severity); effort = Math.min(0.97, skill.brake * (1 + 0.2 * severity)); }
    else if (bend?.mistake === Mistake.Early) corner = skill.corner * (1 - 0.1 * severity);
    let passing = false, ceiling = Infinity;
    if (blocked) {
      const left = blocked.d - 2.3, right = blocked.d + 2.3;
      const clearLeft = left >= -width && !this.#occupied(race, car, left), clearRight = right <= width && !this.#occupied(race, car, right);
      passing = clearLeft || clearRight;
      if (passing) {
        // Both sides open: a bold driver takes the inside of the next bend, anyone else the nearer side.
        let inside = 0;
        if (clearLeft && clearRight && style.attack >= 0.5) {
          for (let ahead = 10; ahead <= 120 && inside === 0; ahead += 5) { const k = sampleCourse(course, car.s + ahead).kappa; if (Math.abs(k) > DEFEND_BEND) inside = Math.sign(k); }
        }
        lateral = inside > 0 ? right : inside < 0 ? left : clearLeft && (!clearRight || Math.abs(left - car.d) <= Math.abs(right - car.d)) ? left : right;
        // Alongside into a bend (overlapping, already out of its wake): brake later, by the driver's attack.
        if (blockedGap < 6 && Math.abs(car.d - blocked.d) > 1.9 && !bend?.mistake) { corner = Math.min(0.99, corner + 0.02 * style.attack); effort = Math.min(0.97, effort * (1 + 0.15 * style.attack)); }
      }
      // No way past: hold back and match its speed, braking hard if it has stopped or spun.
      else ceiling = Math.max(0, blocked.u) * 0.95 + Math.sqrt(2 * 9 * Math.max(0, blockedGap - 7));
    }
    // Target speed: the slowest corner within braking reach. Defending the inside of a bend, the driver plans for the
    // tighter inside line.
    const grip = spec.grip * effects.grip * (rain ? spec.rainGrip : 1), inside = memory.defence ? Math.max(0, width - DEFEND_ROOM) : 0;
    const curvature = skill.hands ? (ahead: number) => Math.abs(sampleCourse(course, car.s + ahead).kappa)
      : inside > 0
      ? (ahead: number) => { const k = Math.abs(sampleCourse(course, car.s + ahead).kappa); return Math.max(line.curvature[lineIndex(line, course, car.s + ahead)]!, k / Math.max(0.3, 1 - k * inside)); }
      : (ahead: number) => line.curvature[lineIndex(line, course, car.s + ahead)]!;
    let target = Math.min(ceiling, brakingSpeed(spec, grip, corner, effort, speed, line.step, curvature, memory.braking, lineIndex(line, course, car.s)));
    // Move over, and back onto the line, at a pace the steering can follow.
    memory.offset = clamp(lateral - racing, memory.offset - MOVE_OVER / DRIVE_HZ, memory.offset + MOVE_OVER / DRIVE_HZ);
    lateral = racing + memory.offset;
    // Never squeeze a car alongside: keep two metres from it on its side.
    for (const other of race.cars) {
      if (other === car || !race.solid(other) || Math.abs(courseGap(course, car.s, other.s)) > 4.8) continue;
      if (other.d > car.d) lateral = Math.min(lateral, other.d - 2);
      else lateral = Math.max(lateral, other.d + 2);
    }
    lateral = clamp(lateral, -width, width);
    // Pure pursuit to the target point, expressed in the car's body frame.
    const turn = courseHeading(course, car.s + lookahead) - courseHeading(course, car.s);
    const kappa = turn / lookahead, half = turn / 2;
    const chord = Math.abs(kappa) > 1e-6 ? 2 * sin(half) / kappa : lookahead;
    const tx = chord * cos(half) - lateral * sin(turn), ty = chord * sin(half) + lateral * cos(turn) - car.d;
    const c = cos(car.psi), s = sin(car.psi);
    const bx = tx * c + ty * s, by = -tx * s + ty * c;
    const pursuit = 2 * by / Math.max(1, bx * bx + by * by);
    const desired = clamp((pursuit - effects.pull / (spec.cgToFront + spec.cgToRear)) / steeringCurvature(spec, car.u, speed), -1, 1);
    // Pick the input whose steering position after this tick lands nearest, predicted as the race moves
    // the wheel: quickly into a bend (roadWheel). Without that, turning into a bend the guess fell short,
    // the driver picked the wrong key about one tick in twenty-two and lost places in traffic.
    const steering = skill.hands ? byEye(memory, skill.hands, course, lateral) : steeringInput(course, spec, car, desired);
    this.targets.set(slot, target);
    let input = steering;
    if (speed > target + 0.6) input |= CONTROL.brake;
    else if (speed < target - 0.2 && !lift) input |= CONTROL.throttle;
    // With drift charge, drift through each bend while steering into it, banking boost for the straight: only where
    // the front tyres alone could hold the bend, because under power the sliding tail holds almost nothing (on real
    // mountain roads, drifting the bends taken at the limit cost more time than the boost won back).
    const roadBend = road.kappa;
    const front = spec.cgToRear / (spec.cgToFront + spec.cgToRear);
    const charging = skill.drift && spec.driftCharge > 0 && !car.boosting && car.energy < 1000 - spec.boostRecharge && speed > 25
      && Math.abs(roadBend) >= DRIFT_BEND && Math.sign(desired) === Math.sign(roadBend) && !blocked && (input & CONTROL.throttle) !== 0
      && cornerSpeed(spec, mu * front, sharp) > speed;
    // Boost on a clear straight, or past a car once nothing is in the way for a second, once enough energy is banked, and keep a burst going.
    const clearPath = passing && !race.cars.some(other => other !== car && race.solid(other) && Math.abs(other.d - car.d) < 2.4
      && courseGap(course, car.s, other.s) > -2 && courseGap(course, car.s, other.s) < Math.max(30, speed * 1.2));
    if (charging) input |= CONTROL.drift;
    else if (input & CONTROL.throttle && target >= spec.topSpeed && speed > 30 && (!blocked || clearPath)
      && (car.boosting ? car.energy > spec.boostCost * 2 : car.energy >= skill.boostAt)) input |= CONTROL.boost;
    return input;
  }

  #occupied(race: DriveRace, car: DriveCar, lateral: number): boolean {
    return race.cars.some(other => other !== car && race.solid(other) && Math.abs(courseGap(race.course, car.s, other.s)) < 7 && Math.abs(other.d - lateral) < 1.9);
  }
}

import {
  TECH_NODES, applyAward, buyPart, fitPart, garageTune, newGarage, partState, raceAward, techNode,
  type FieldId, type GarageSave, type PartAudience, type TechNode,
} from '../../src/game/garage-tech';
import { CONTROL } from '../../src/game/rules';
import { GRID_LANES, garageRace, type GarageRace } from '../../src/game/garage-grid';
import { CHAPTERS, chapterPosition, storyObjectiveMet } from '../../src/game/story';
import { nextPick } from '../../src/game/story-pit';
import { STOCK_TUNE, type CarTune } from '../../src/game/tuned-engine';
import { DRIVER_SKILLS, DriveAI, type DriverSkill } from '../../src/game/drive/ai';
import { courseGap, sampleCourse } from '../../src/game/drive/course';
import { atan2, clamp, sin } from '../../src/game/drive/dmath';
import { DriveStatus, roadWheel, steerTick, steeringCurvature, type DriveCar, type DriveRace } from '../../src/game/drive/race';
import { arcadeDriveRace } from '../../src/game/drive/setup';

/** Garage balance reference drivers on the local driving model. Rookie and
 * regular are keyboard players: they steer from what the car did a moment ago,
 * aim a little ahead, read bends imperfectly, tap keys rather than hold a
 * steady angle, lift or brake when they run wide and keep their own boost
 * habits. They brake for the bends they see, overrating how fast a bend can
 * be taken, as a player who does not know the road would; since the Arcade
 * courses took their real roads' bends (2026-11-11) every lap has corners a
 * car must brake for. Seeds vary their lane, judgement and lapses. Club, pro
 * and ace are the shipped DriveAI opponents.
 */
export type DriverProfile = 'rookie' | 'regular' | 'club' | 'pro' | 'ace';
export const PROFILES: readonly DriverProfile[] = ['rookie', 'regular', 'club', 'pro', 'ace'];
/** The drivers each `bestFor` tag promises to help. */
export const AUDIENCE_PROFILES: Readonly<Record<PartAudience, readonly DriverProfile[]>> = {
  everyone: PROFILES, boost: ['rookie', 'regular', 'pro', 'ace'], drift: ['ace'],
  recovery: ['rookie', 'regular'], traffic: ['regular', 'club', 'pro'], clean: ['pro', 'ace'],
};

export interface HumanStyle {
  /** Perception lag (ticks): the driver steers from what the car did this long ago. */
  readonly delay: number;
  /** Seconds ahead the driver aims. */
  readonly preview: number;
  /** Share of the bend ahead the driver allows for; the rest becomes a wide line. */
  readonly anticipation: number;
  /** Steering-position error tolerated before pressing a key. */
  readonly deadband: number;
  /** Ticks between steering decisions: a key stays pressed or released at least this long. */
  readonly cadence: number;
  /** Chance per 40 m of a lapse that doubles the lag. Tied to the road, so before-and-after runs share them. */
  readonly lapse: number;
  /** Fire the boost on a straight only with a full tank, or from 80% of one. */
  readonly boost: 'full' | 'straights';
  /** Seconds of look-ahead in which heading for the outside rail of a bend makes the driver lift, then brake. */
  readonly panic: number;
  /** How the driver reads the bends ahead: the speed it believes a bend allows (`optimism` × the tyres' limit), the
   * share of full braking it uses, and the seconds it takes to react. scripts/drive-check.ts first tuned these on the
   * street routes, where a rookie overrated every bend by 15% and a regular by 7%. On the Arcade roads the HUD's corner
   * cue warns of each bend the car is too fast for (renderer.ts `#roadCue`), so a rookie reads them to within 5% and a
   * regular to within 3%: overrating Hakone's bends by 15% wrecked every rookie within 3.2–4.9 km, sliding into the rail
   * at bend after bend of 60–80 m, and at 7% a regular in Act 3's tuned car wrecked on every try. */
  readonly reading: { readonly optimism: number; readonly brake: number; readonly reaction: number };
}
export const HUMAN_STYLES: Readonly<Record<'rookie' | 'regular', HumanStyle>> = {
  rookie: { delay: 6, preview: 1, anticipation: 0.8, deadband: 0.22, cadence: 3, lapse: 0.08, boost: 'full', panic: 0.5,
    reading: { optimism: 1.05, brake: 0.8, reaction: 0.45 } },
  regular: { delay: 5, preview: 0.9, anticipation: 0.85, deadband: 0.12, cadence: 2, lapse: 0.05, boost: 'straights', panic: 0.35,
    reading: { optimism: 1.03, brake: 0.88, reaction: 0.35 } },
};

const hash = (a: number, b: number, c: number) => {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

interface Seen { readonly s: number; readonly d: number; readonly psi: number; readonly u: number }
export class HumanDriver {
  readonly #seen: Seen[] = [];
  readonly #lane: number; readonly #anticipation: number; readonly #deadband: number;
  #steer = 0; #next = 0; #stuck = 0; #reverse = 0; #pass: { slot: number; side: number } | null = null;
  constructor(readonly style: HumanStyle, readonly slot: number, readonly seed: number) {
    this.#lane = [-2, 0, 2][Math.floor(hash(seed, slot, 7) * 3)]!;
    this.#anticipation = style.anticipation * (0.9 + 0.2 * hash(seed, slot, 11));
    this.#deadband = style.deadband * (0.8 + 0.4 * hash(seed, slot, 13));
  }
  control(race: DriveRace): number {
    const car = race.cars[this.slot]!, spec = race.specs[this.slot]!, style = this.style, course = race.course;
    if (car.status !== DriveStatus.Racing || race.done) return 0;
    this.#seen.push({ s: car.s, d: car.d, psi: car.psi, u: car.u });
    if (this.#seen.length > style.delay * 2 + 1) this.#seen.shift();
    // Stuck against a rail or facing backwards: back out, as anyone would.
    if (this.#reverse > 0) { this.#reverse--; return CONTROL.brake | (car.psi > 0 ? CONTROL.right : CONTROL.left); }
    if (race.tick > 60 && (car.u < 1.5 || Math.abs(car.psi) > 1.9)) this.#stuck++; else this.#stuck = 0;
    if (this.#stuck > 45) { this.#stuck = 0; this.#reverse = 30; return CONTROL.brake; }
    const lapse = hash(Math.floor(car.s / 40), this.slot, this.seed) < style.lapse;
    const seen = this.#seen[Math.max(0, this.#seen.length - 1 - (lapse ? style.delay * 2 : style.delay))]!, speed = Math.max(seen.u, 0);
    // The point the driver aims at, and the bend they see before it.
    const L = clamp(speed * style.preview, 10, 120);
    let bend = 0;
    for (let k = 1; k <= 4; k++) bend += sampleCourse(course, seen.s + L * k / 4).kappa / 4;
    const width = sampleCourse(course, car.s + L).halfWidth - 1.4;
    // The nearest car in the way: pick a side to pass it and stick to it.
    let target = this.#lane, ahead: DriveCar | null = null, aheadGap = Infinity;
    for (const other of race.cars) {
      if (other === car || !race.solid(other)) continue;
      const gap = courseGap(course, car.s, other.s);
      if (gap > 0 && gap < Math.max(14, car.u * 0.8) && gap < aheadGap && (Math.abs(other.d - target) < 2.1 || Math.abs(other.d - car.d) < 2.1)) { ahead = other; aheadGap = gap; }
    }
    if (ahead) {
      if (this.#pass?.slot !== ahead.slot) {
        const left = ahead.d - 2.7, right = ahead.d + 2.7;
        this.#pass = { slot: ahead.slot, side: left < -width ? 1 : right > width ? -1 : car.d <= ahead.d ? -1 : 1 };
      }
      target = ahead.d + this.#pass.side * 2.7;
    } else this.#pass = null;
    // Room for a car alongside.
    for (const other of race.cars) {
      if (other === car || !race.solid(other) || Math.abs(courseGap(course, car.s, other.s)) >= 5 || Math.abs(other.d - car.d) >= 2.3) continue;
      target = other.d > car.d ? Math.min(target, other.d - 2.4) : Math.max(target, other.d + 2.4);
    }
    target = clamp(target, -width, width);
    const angle = atan2(target + 0.5 * this.#anticipation * bend * L * L - seen.d, L) - seen.psi;
    const desired = clamp(2 * sin(angle) / L / steeringCurvature(spec, Math.max(seen.u, 0.1), speed), -1, 1);
    // Keys, every few ticks: the one that keeps the wheel nearest the angle wanted, as the
    // wheel really moves (quickly into a bend, roadWheel).
    if (race.tick >= this.#next && Math.abs(desired - car.steer) > this.#deadband) {
      this.#next = race.tick + style.cadence;
      let best = Infinity;
      const moving = Math.sqrt(car.u * car.u + car.v * car.v);
      for (const [bit, aim] of [[0, 0], [CONTROL.left, -1], [CONTROL.right, 1]] as const) {
        const assist = roadWheel(course, spec, car, aim, moving);
        let wheel = car.steer, error = 0;
        for (let t = 0; t < style.cadence; t++) { wheel = steerTick(wheel, aim, car.u, assist); error += Math.abs(wheel - desired); }
        if (error < best - 1e-9) { best = error; this.#steer = bit; }
      }
    }
    let input = this.#steer | CONTROL.throttle;
    // Heading for the outside rail of a bend: lift, and brake when it is close.
    const rail = sampleCourse(course, car.s).halfWidth + course.railOffset - spec.halfWidth;
    const soon = seen.d + speed * sin(seen.psi) * style.panic, outside = bend !== 0 && soon * bend < 0 && car.u > 30;
    if (outside && Math.abs(soon) > rail - 0.8) input &= ~CONTROL.throttle;
    if (outside && Math.abs(soon) > rail + 0.5) input |= CONTROL.brake;
    // Boost habits, never straight into the back of a car.
    const clear = !race.cars.some(other => other !== car && race.solid(other) && Math.abs(other.d - car.d) < 2.2
      && courseGap(course, car.s, other.s) > 0 && courseGap(course, car.s, other.s) < 35);
    if (input & CONTROL.throttle && clear && (car.boosting ? car.energy >= spec.boostCost * 2
      : Math.abs(bend) < 0.0015 && car.energy >= (style.boost === 'full' ? 1000 - spec.boostRecharge * 2 : 800))) input |= CONTROL.boost;
    return this.#pedals(race, input);
  }

  /** Brake for the bends ahead as the driver reads them: off the throttle near the speed it believes the sharpest bend
   * within its braking reach allows, on the brake above it. */
  #pedals(race: DriveRace, input: number): number {
    const car = race.cars[this.slot]!, spec = race.specs[this.slot]!, reading = this.style.reading;
    const speed = Math.max(car.u, 0), grip = spec.grip * 9.81;
    const corner = (kappa: number) => { const k = Math.abs(kappa) - grip * spec.downforce / 5184; return k <= 1e-6 ? 200 : Math.sqrt(grip / k); };
    const decel = (v: number) => (0.78 * grip * (1 + spec.downforce * v * v / 5184) + spec.drag * v * v / spec.mass) * reading.brake;
    const reach = speed * speed / (2 * decel(speed * 0.7)) + speed * reading.reaction + 10;
    let target = Infinity;
    for (let ahead = 0; ahead <= reach; ahead += 3) {
      const bend = corner(sampleCourse(race.course, car.s + ahead).kappa) * reading.optimism;
      target = Math.min(target, Math.sqrt(bend * bend + 2 * decel(bend) * Math.max(0, ahead - speed * reading.reaction)));
    }
    if (speed > target * 1.02) return (input & ~(CONTROL.throttle | CONTROL.boost)) | CONTROL.brake;
    return speed > target * 0.98 ? input & ~(CONTROL.throttle | CONTROL.boost) : input;
  }
}

/** An AI test driver's seed moves its lane, as a player's seed varies theirs: seed 0 keeps the grid's lane, then
 * 0.15 m steps to either side (-0.15, +0.15, -0.3, +0.3, ...). One AI race is chaotic, so a ladder rung races several.
 * The ladder's 32 lanes stay within 2.4 m of the line, about as far as the reference drivers' lanes spread. With
 * 0.3 m steps the outer lanes ran 3.9–4.8 m off the line beside the rail, and a ¥120k car podiumed Championship
 * only from there. */
export const laneShift = (seed: number): number => seed <= 0 ? 0 : 0.15 * Math.ceil(seed / 2) * (seed % 2 ? -1 : 1);
function driver(profile: DriverProfile, slot: number, seed: number, ai: DriveAI): (race: DriveRace) => number {
  if (profile === 'rookie' || profile === 'regular') { const human = new HumanDriver(HUMAN_STYLES[profile], slot, seed); return race => human.control(race); }
  return race => ai.control(race, slot);
}

export interface GarageRun {
  /** Race time in ticks. A wreck or a timeout counts as the time limit plus the distance left at stock top speed. */
  readonly ticks: number;
  readonly wrecked: boolean;
  readonly damage: number;
  /** Rail, car and sign hits above 4 m/s of delta-v, as the clean-run bonus counts them. */
  readonly impacts: number;
  /** Ticks more than 6 m off the road's centre line while the game watches the race (pack races only). */
  readonly offroad?: number;
  readonly place: number;
  /** Every car's race time and place, by slot: final only when the race ran to the end. */
  readonly field: readonly number[];
  readonly places: readonly number[];
}
function raceTicks(race: DriveRace, slot: number): number {
  const car = race.cars[slot]!;
  return car.status === DriveStatus.Finished ? car.finishTime : race.course.maxTicks + (race.course.finish - car.s) / (STOCK_TUNE.topSpeed * 0.03);
}
function finish(race: DriveRace, slot: number, impacts: number): GarageRun {
  const car = race.cars[slot]!, places = race.ranking();
  return { ticks: raceTicks(race, slot), wrecked: car.status === DriveStatus.Wrecked, damage: car.damage.total, impacts,
    place: places[slot]!, field: race.cars.map(other => raceTicks(race, other.slot)), places };
}

/** A time trial on a clear road: the test car alone beside a parked stock car on the grid. */
export function soloRace(trackId: number, profile: DriverProfile, tune: CarTune, seed = 0): GarageRun {
  const race = arcadeDriveRace(trackId, [tune, STOCK_TUNE]);
  const ai = new DriveAI([{ ...DRIVER_SKILLS[profile === 'rookie' || profile === 'regular' ? 'club' : profile], lane: 0 }, DRIVER_SKILLS.club]);
  const drive = driver(profile, 0, seed, ai);
  let impacts = 0;
  while (!race.done && race.cars[0]!.status === DriveStatus.Racing) {
    race.step([drive(race), 0]);
    impacts += race.events.filter(event => event.slot === 0 && (event.kind === 'wall' || event.kind === 'car' || event.kind === 'prop') && event.strength > 4).length;
  }
  return finish(race, 0, impacts);
}

/** The AI's seed for one race: deterministic, so the report re-runs exactly, and different from race to race, as the
 * game's fresh seed for every race makes the drivers' mistakes and defensive choices differ. It follows the track, the
 * test car's slot and the run's seed, never the build, so runs that compare builds on the same seed stay paired. */
export function raceSeed(trackId: number, slot: number, seed: number): number {
  let h = (Math.imul(trackId + 1, 0x9e3779b1) ^ Math.imul(slot + 1, 0x85ebca77) ^ Math.imul(seed + 1, 0xc2b2ae3d)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}
/** A pack race as the harness runs it: the game's grid (garage-grid.ts `garageRace`, which already holds the test car's
 * tune in the player's slot) with the harness's own driver there. That slot keeps the test profile's skill (club for
 * the keyboard drivers, whom the AI never steers), no racecraft style and the seed's lane shift; every other car is the
 * game's. */
export interface PackSetup { readonly slot: number; readonly tunes: readonly CarTune[]; readonly drivers: readonly DriverSkill[]; readonly aiSeed: number }
export function packSetup(trackId: number, profile: DriverProfile, seed: number, grid: GarageRace): PackSetup {
  const slot = grid.playerSlot, cars = grid.names.length;
  if (!Number.isInteger(slot) || slot < 0 || slot >= cars) throw new RangeError('A garage grid needs the player on the grid');
  if (grid.tunes.length !== cars || grid.drivers.length !== cars) throw new RangeError('A garage grid needs a car and a driver for every name');
  for (let index = 0; index < cars; index++) {
    if (grid.names[index] === undefined || !grid.tunes[index] || !grid.drivers[index]) throw new RangeError('A garage grid needs a car and a driver for every name');
  }
  const own: DriverSkill = { ...DRIVER_SKILLS[profile === 'rookie' || profile === 'regular' ? 'club' : profile], lane: GRID_LANES[slot]! + laneShift(seed) };
  return { slot, tunes: grid.tunes, drivers: grid.drivers.map((driver, index) => index === slot ? own : driver), aiSeed: raceSeed(trackId, slot, seed) };
}
/** Ticks after a wreck, and after the flag, for which the game keeps watching the player's race before the rest of the
 * field is run to the flag at once (main.ts): impacts and time off the road count only while it watches. */
const WATCH_AFTER_WRECK = 90, WATCH_AFTER_FLAG = 60;
/** Whether the game's race loop (main.ts) steps the next tick with the clean-run bookkeeping (`trackPlayer`), judged as
 * it judges it, before the step: the player still racing, or less than 90 ticks after a wreck or 60 after the flag. The
 * step on which the clock runs out is watched too: the game counts it before it sees that the race is over. */
export const watching = (car: { readonly status: DriveStatus; readonly wreckTick: number; readonly finishTime: number }, tick: number): boolean =>
  car.status === DriveStatus.Racing || car.status === DriveStatus.Wrecked && tick - car.wreckTick < WATCH_AFTER_WRECK
  || car.status === DriveStatus.Finished && tick - car.finishTime < WATCH_AFTER_FLAG;
/** Off the road, as the clean-run rule counts it: more than 6 m from the road's centre line (main.ts `trackPlayer`). */
const OFFROAD_METRES = 6;

/** An eight-car garage race on `grid`: a practice field or story chapter as the game builds it, the test car in the
 * grid's player slot. It runs until the test car is done, unless `full` asks for every car's finish (for a place that
 * holds: a wrecked car drops behind every car still running). */
export function packRace(trackId: number, profile: DriverProfile, seed: number, grid: GarageRace, full = false): GarageRun {
  const { slot, tunes, drivers, aiSeed } = packSetup(trackId, profile, seed, grid);
  const race = arcadeDriveRace(trackId, tunes);
  const ai = new DriveAI(drivers, aiSeed);
  const drive = driver(profile, slot, seed, ai);
  let impacts = 0, offroad = 0;
  while (!race.done && (full || race.cars[slot]!.status === DriveStatus.Racing)) {
    const watched = watching(race.cars[slot]!, race.tick);
    race.step(race.cars.map(car => car.slot === slot ? drive(race) : ai.control(race, car.slot)));
    if (!watched) continue;
    const me = race.cars[slot]!;
    impacts += race.events.filter(event => event.slot === slot && (event.kind === 'wall' || event.kind === 'car' || event.kind === 'prop') && event.strength > 4).length;
    if (me.status !== DriveStatus.Finished && Math.abs(me.d) > OFFROAD_METRES) offroad++;
  }
  return { ...finish(race, slot, impacts), offroad };
}
/** The clean-run bonus's rule (main.ts): no impacts, and at most a second off the road. */
export const cleanRun = (run: GarageRun): boolean => run.impacts === 0 && (run.offroad ?? 0) <= 30;

/** A part's prerequisites, taking the first option wherever a fork must be owned. */
export function partContext(id: string): string[] {
  const owned = new Set<string>();
  const add = (part: string) => {
    if (owned.has(part)) return;
    const node = techNode(part)!;
    node.requires.forEach(add);
    if (node.requiresAny && !node.requiresAny.some(req => owned.has(req))) add(node.requiresAny[0]!);
    owned.add(part);
  };
  const node = techNode(id)!;
  node.requires.forEach(add);
  if (node.requiresAny) add(node.requiresAny[0]!);
  return [...owned];
}
/** Parts a garage holding `owned` could buy next, money aside. */
export const purchasable = (owned: readonly string[]): TechNode[] => TECH_NODES.filter(node => !owned.includes(node.id)
  && node.requires.every(id => owned.includes(id)) && (!node.requiresAny || node.requiresAny.some(id => owned.includes(id)))
  && !(node.fork && owned.some(id => techNode(id)!.fork === node.fork)));
export const mean = (values: readonly number[]): number => values.reduce((sum, v) => sum + v, 0) / values.length;
/** Mean of the middle half: a spin or a wreck in one run does not swamp the rest. */
export function interquartileMean(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b), cut = Math.floor(sorted.length / 4);
  return mean(sorted.length > 3 ? sorted.slice(cut, sorted.length - cut) : sorted);
}

/** An Arcade story chapter's grid as the game builds it (garage-grid.ts), the test car's tune in the player's slot.
 * `chapter` is its id. */
export const storyGarage = (chapter: number, equalCars: boolean, tune: CarTune): GarageRace => garageRace({ story: chapterPosition(chapter) }, equalCars, tune);
/** Whether an Arcade story chapter's objective is met from the player's slot, with tuned or equal cars. `chapter` is its id. */
export function storyRace(chapter: number, profile: DriverProfile, tune: CarTune, seed = 0, equalCars = false): { run: GarageRun; cleared: boolean } {
  const index = chapterPosition(chapter);
  const run = packRace(CHAPTERS[index]!.trackId!, profile, seed, storyGarage(chapter, equalCars, tune), true);
  return { run, cleared: storyObjectiveMet(index, run.place, run.places[7]) };
}

/** How a player spends at each pre-race garage: the crew's picks, nothing at all,
 * or a casual habit of buying the cheapest or the priciest part on offer. */
export type SpendPolicy = 'picks' | 'stock' | 'cheapest' | 'priciest';
export interface Campaign {
  /** Races per Arcade chapter until its objective was met; `limit + 1` marks a chapter never cleared. */
  readonly tries: readonly number[];
  /** First try per chapter: ticks ahead of the faster of the two non-crew cars (negative behind). */
  readonly leads: readonly number[];
  readonly spent: number;
}
/** Retries before a campaign counts a chapter as a wall. */
export const STORY_TRIES = 15;
/** Plays the story's Arcade chapters from a new garage, as main.ts runs them: pre-race garage, race, prize money, retry until cleared. */
export function storyCampaign(profile: DriverProfile, seed: number, policy: SpendPolicy, limit = STORY_TRIES): Campaign {
  let save = newGarage();
  const tries: number[] = [], leads: number[] = [];
  for (const [index, chapter] of CHAPTERS.entries()) {
    // Street-race chapters run equal cars for no prize money: they neither spend nor earn.
    if (chapter.trackId === undefined) continue;
    let races = 0, cleared = false;
    while (!cleared && races < limit) {
      save = shop(save, chapter.trackId, policy);
      const run = packRace(chapter.trackId, profile, seed * 1000 + chapter.id * 20 + races, storyGarage(chapter.id, save.stock, garageTune(save)), true);
      cleared = storyObjectiveMet(index, run.place, run.places[7]);
      if (!races) leads.push(Math.min(run.field[5]!, run.field[7]!) - run.ticks);
      save = applyAward(save, raceAward(save, { place: run.place, cars: 8, field: null, chapter: chapter.id, objective: cleared, clean: cleanRun(run) }), chapter.id);
      races++;
    }
    tries.push(cleared ? races : limit + 1);
  }
  return { tries, leads, spent: save.earned + 12000 - save.money };
}
function shoppingChoice(save: GarageSave, trackId: number, policy: SpendPolicy): TechNode | null {
  if (policy === 'stock') return null;
  if (policy === 'picks') { const pick = nextPick(save, trackId); return pick && ['available', 'stored'].includes(partState(save, pick.id)) ? pick : null; }
  const open = TECH_NODES.filter(node => partState(save, node.id) === 'available').sort((a, b) => policy === 'cheapest' ? a.cost - b.cost : b.cost - a.cost);
  return open[0] ?? null;
}
/** One pre-race garage visit with a spending habit: buy (or fit) until the habit finds nothing more. */
export function shop(save: GarageSave, trackId: number, policy: SpendPolicy): GarageSave {
  for (let part = shoppingChoice(save, trackId, policy); part; part = shoppingChoice(save, trackId, policy)) {
    save = partState(save, part.id) === 'stored' ? fitPart(save, part.id) : buyPart(save, part.id);
  }
  return save;
}
/** Finishing place in a practice field from the usual player slot, the whole field raced to the flag. */
export const fieldPlace = (field: FieldId, trackId: number, profile: DriverProfile, tune: CarTune, seed = 0): number =>
  packRace(trackId, profile, seed, garageRace({ field }, false, tune), true).place;

import { readFileSync } from 'node:fs';
import { applyAward, garageTune, newGarage, raceAward, storyRivals, type GarageSave } from '../../src/game/garage-tech';
import { CONTROL } from '../../src/game/rules';
import { CHAPTERS, storyGrid, storyStreetGrid } from '../../src/game/story';
import { STREET_ASSET_MANIFEST } from '../../src/game/street/asset-manifest';
import { STOCK_TUNE, type CarTune } from '../../src/game/tuned-engine';
import { DRIVER_SKILLS, DriveAI, type DriverSkill } from '../../src/game/drive/ai';
import { driverStyle, streetStoryField } from '../../src/game/drive/drivers';
import { courseGap, courseHeading, sampleCourse } from '../../src/game/drive/course';
import { atan2, clamp, cos, sin } from '../../src/game/drive/dmath';
import { DriveStatus, type DriveRace } from '../../src/game/drive/race';
import { arcadeDriveRace, streetDriveRace } from '../../src/game/drive/setup';
import { cornerCue } from '../../src/game/drive/standings';
import { HUMAN_STYLES, HumanDriver, shop } from './garage-drivers';

/** Naive keyboard players, for judging how the game plays rather than the garage's balance. They know nothing of how
 * the wheel winds on: they look a fixed time ahead with a fifth of a second's lag, hold a key while the road ahead
 * points away from the nose and let it go when it points back (bang-bang with hysteresis, every press at least a tenth
 * of a second), keep the throttle down and brake for a bend once they see they are too fast for it, by their own
 * misjudged eye. They never drift; they fire the boost on a straight with a full tank. */
export interface NaiveStyle {
  /** Perception lag (ticks). */
  readonly delay: number;
  /** Seconds ahead the driver aims at the road. */
  readonly preview: number;
  /** Angle (rad) between the nose and the aim point before a key goes down, and the angle at which it comes up. */
  readonly press: number; readonly release: number;
  /** Ticks a key stays down at least. */
  readonly minPress: number;
  /** The speed the driver believes a bend allows, as a share of the tyres' real limit. */
  readonly judgement: number;
  /** Seconds before the driver reacts to a bend it is too fast for. */
  readonly reaction: number;
  /** Who decides when to brake: the driver's own eye (default), the HUD's corner cue (standings.ts `cornerCue`), or
   * the Arcade HUD's cue before 2026-12-05 (0.95 g of grip, 7 m/s² of braking). */
  readonly pedals?: 'eye' | 'cue' | 'oldcue';
}
export const NAIVE_STYLES = {
  /** Steady: 0.2 s lag, aims 0.9 s ahead, judges bends about right. */
  steady: { delay: 6, preview: 0.9, press: 0.035, release: 0.008, minPress: 3, judgement: 1, reaction: 0.3 },
  /** Slow: 0.27 s lag. */
  slow: { delay: 8, preview: 0.9, press: 0.035, release: 0.008, minPress: 3, judgement: 1, reaction: 0.4 },
  /** Twitchy: looks only 0.6 s ahead and stabs at the keys. */
  twitchy: { delay: 6, preview: 0.6, press: 0.02, release: 0.004, minPress: 3, judgement: 1, reaction: 0.3 },
  /** Brave: overrates every bend by 12%. */
  brave: { delay: 6, preview: 0.9, press: 0.035, release: 0.008, minPress: 3, judgement: 1.12, reaction: 0.3 },
  /** Steady hands, braking only when the HUD's corner cue says BRAKE. */
  cue: { delay: 6, preview: 0.9, press: 0.035, release: 0.008, minPress: 3, judgement: 1, reaction: 0.3, pedals: 'cue' },
  /** Steady hands, braking when the old Arcade cue said BRAKE. */
  oldcue: { delay: 6, preview: 0.9, press: 0.035, release: 0.008, minPress: 3, judgement: 1, reaction: 0.3, pedals: 'oldcue' },
} as const satisfies Record<string, NaiveStyle>;
export type NaiveName = keyof typeof NAIVE_STYLES;

interface Seen { readonly s: number; readonly d: number; readonly psi: number; readonly u: number }
export class NaiveDriver {
  readonly #seen: Seen[] = [];
  #key = 0; #held = 0; #stuck = 0; #reverse = 0; #boosting = false;
  constructor(readonly style: NaiveStyle, readonly slot: number, readonly lane = 0) {}
  control(race: DriveRace): number {
    const car = race.cars[this.slot]!, spec = race.specs[this.slot]!, style = this.style, course = race.course;
    if (car.status !== DriveStatus.Racing || race.done) return 0;
    this.#seen.push({ s: car.s, d: car.d, psi: car.psi, u: car.u });
    if (this.#seen.length > style.delay + 1) this.#seen.shift();
    if (this.#reverse > 0) { this.#reverse--; return CONTROL.brake | (car.psi > 0 ? CONTROL.right : CONTROL.left); }
    if (race.tick > 60 && (car.u < 1.5 || Math.abs(car.psi) > 1.9)) this.#stuck++; else this.#stuck = 0;
    if (this.#stuck > 45) { this.#stuck = 0; this.#reverse = 30; this.#key = 0; return CONTROL.brake; }
    const seen = this.#seen[0]!, speed = Math.max(0, seen.u);
    // Aim at the road a fixed time ahead, in its own lane, or beside a car in the way.
    const L = clamp(speed * style.preview, 8, 90);
    let lane = this.lane;
    for (const other of race.cars) {
      if (other === car || !race.solid(other)) continue;
      const gap = courseGap(course, car.s, other.s);
      if (gap > 0 && gap < Math.max(12, car.u * 0.7) && Math.abs(other.d - car.d) < 2.2) {
        const half = sampleCourse(course, car.s + gap).halfWidth - 1.2;
        lane = clamp(other.d + (other.d > 0 ? -2.6 : 2.6), -half, half);
      }
    }
    const turn = courseHeading(course, seen.s + L) - courseHeading(course, seen.s), kappa = turn / L, half = turn / 2;
    const chord = Math.abs(kappa) > 1e-6 ? 2 * sin(half) / kappa : L;
    const tx = chord * cos(half) - lane * sin(turn), ty = chord * sin(half) + lane * cos(turn) - seen.d;
    const c = cos(seen.psi), s = sin(seen.psi);
    const angle = atan2(-tx * s + ty * c, tx * c + ty * s);
    this.#held++;
    if (this.#key !== 0) {
      if (this.#held >= style.minPress && angle * this.#key < style.release) { this.#key = 0; this.#held = 0; }
    } else if (this.#held >= 1 && Math.abs(angle) > style.press) { this.#key = angle > 0 ? 1 : -1; this.#held = 0; }
    let input = this.#key > 0 ? CONTROL.right : this.#key < 0 ? CONTROL.left : 0;
    // Pedals: the bends ahead as this driver judges them.
    const rain = race.weather(race.tick).rain, mu = spec.grip * (rain ? spec.rainGrip : 1);
    const brake = 0.75 * mu * 9.81;
    const reach = speed * speed / (2 * brake) + speed * style.reaction + 15;
    let allowed = Infinity;
    for (let ahead = 0; ahead <= reach; ahead += 5) {
      const k = Math.abs(sampleCourse(course, seen.s + ahead).kappa) - mu * 9.81 * spec.downforce / 5184;
      const corner = (k <= 1e-6 ? 200 : Math.sqrt(mu * 9.81 / k)) * style.judgement;
      allowed = Math.min(allowed, Math.sqrt(corner * corner + 2 * brake * Math.max(0, ahead - speed * style.reaction)));
    }
    if (style.pedals === 'cue' || style.pedals === 'oldcue') {
      // Following the HUD: brake while it says BRAKE, otherwise accelerate.
      const brakeNow = style.pedals === 'cue' ? !!cornerCue(race, this.slot)?.brake : oldArcadeCue(race, this.slot);
      if (brakeNow) { this.#boosting = false; return input | CONTROL.brake; }
      input |= CONTROL.throttle;
    } else {
      if (speed > allowed * 1.03) { this.#boosting = false; return input | CONTROL.brake; }
      if (speed < allowed * 0.98) input |= CONTROL.throttle;
    }
    // Boost on a straight with a full tank, and keep it going.
    const straight = allowed > spec.topSpeed * 1.1;
    if (input & CONTROL.throttle && straight && (this.#boosting ? car.energy > spec.boostCost * 2 : car.energy >= 1000 - spec.boostRecharge * 2)) {
      this.#boosting = true; input |= CONTROL.boost;
    } else this.#boosting = false;
    return input;
  }
}

/** The Arcade HUD's corner cue before 2026-12-05 (renderer.ts `#roadCue`): BRAKE when a bend in reach needed more than
 * 0.95 g at the speed left after 7 m/s² of braking. */
export function oldArcadeCue(race: DriveRace, slot: number): boolean {
  const car = race.cars[slot]!, speed = Math.max(0, car.u), reach = Math.max(60, speed * speed / 14 + speed * 0.6);
  for (let ahead = 0; ahead <= reach; ahead += 5) {
    const radius = 1 / Math.max(Math.abs(sampleCourse(race.course, car.s + ahead).kappa), 1e-6);
    const corner = Math.sqrt(0.95 * 9.81 * radius), allowed = Math.sqrt(corner * corner + 14 * Math.max(0, ahead - speed * 0.6));
    if (speed > allowed * 1.04) return true;
  }
  return false;
}

// ---- Story chapters as main.ts and street-practice.ts race them ----------------------------------------------------

/** main.ts spreads the Arcade field across the road. */
export const ARCADE_LANES = [0, 0.5, -0.5, 1, -0.3, -1, 0.3, 0.8];
export const ARCADE_PLAYER = 6;
/** Arcade chapters' player tune when the crew's picks are bought at every pre-race garage and each chapter is cleared
 * on its first try (third place). */
export function pickTunes(): Map<number, CarTune> {
  let save: GarageSave = newGarage();
  const tunes = new Map<number, CarTune>();
  for (const chapter of CHAPTERS) {
    if (chapter.trackId === undefined) continue;
    save = shop(save, chapter.trackId, 'picks');
    tunes.set(chapter.id, garageTune(save));
    save = applyAward(save, raceAward(save, { place: 3, cars: 8, field: null, chapter: chapter.id, objective: true, clean: false }), chapter.id);
  }
  return tunes;
}

export interface ChapterRace {
  readonly race: DriveRace; readonly playerSlot: number; readonly names: readonly string[];
  /** The AI as the game builds it for this chapter (its skills, lanes and drivers). */
  readonly ai: DriveAI;
  readonly kind: 'arcade' | 'street';
}
/** Street story chapters: the AI field street-practice.ts races. */
export function streetField(): DriverSkill[] {
  return [DRIVER_SKILLS.club, DRIVER_SKILLS.ace, DRIVER_SKILLS.pro, DRIVER_SKILLS.club, DRIVER_SKILLS.pro, DRIVER_SKILLS.ace, DRIVER_SKILLS.club, DRIVER_SKILLS.pro]
    .map((skill, slot) => ({ ...skill, lane: [0, 0.4, -0.4, 0.8, -0.2, -0.8, 0.2, 0.6][slot]! }));
}
const bundles = new Map<string, { track: never; objects: never }>();
function streetBundle(route: string): { track: never; objects: never } {
  let bundle = bundles.get(route);
  if (!bundle) {
    const entry = STREET_ASSET_MANIFEST.find(item => item.id === route);
    if (!entry) throw new Error(`no street route ${route}`);
    bundles.set(route, bundle = JSON.parse(readFileSync(`public/${entry.bundlePath}`, 'utf8')));
  }
  return bundle!;
}
/** A story chapter's race, as the game sets it up (main.ts, street-practice.ts), with the AI's per-race `seed`;
 * `makeAI` lets a test swap the AI. `field: 'practice'` races a street chapter against the practice field instead of
 * the chapter's own drivers (the field every street chapter raced before 2026-12-05). */
export function chapterRace(index: number, playerTune: CarTune = STOCK_TUNE, seed = 0, options: { field?: 'story' | 'practice'; makeAI?: (skills: DriverSkill[], names: readonly string[]) => DriveAI } = {}): ChapterRace {
  const chapter = CHAPTERS[index]!, makeAI = options.makeAI ?? ((skills: DriverSkill[]) => new DriveAI(skills, seed));
  if (chapter.trackId !== undefined) {
    const rivals = storyRivals(chapter.id, 8, ARCADE_PLAYER), names = storyGrid(index);
    const tunes = rivals.map((rival, slot) => slot === ARCADE_PLAYER ? playerTune : rival?.tune ?? STOCK_TUNE);
    const race = arcadeDriveRace(chapter.trackId, tunes, undefined, ARCADE_PLAYER);
    const skills = rivals.map((rival, slot) => ({ ...DRIVER_SKILLS[rival?.skill ?? 'club'], lane: ARCADE_LANES[slot]!, style: driverStyle(names[slot]!) }));
    return { race, playerSlot: ARCADE_PLAYER, names, ai: makeAI(skills, names), kind: 'arcade' };
  }
  const bundle = streetBundle(chapter.route!) as unknown as { track: Parameters<typeof streetDriveRace>[0]; objects: Parameters<typeof streetDriveRace>[1] };
  const names = storyStreetGrid(index);
  const skills = options.field === 'practice' ? streetField().map((skill, slot) => ({ ...skill, style: driverStyle(names[slot]!) })) : streetStoryField(chapter.act, names);
  const race = streetDriveRace(bundle.track, bundle.objects, 8, undefined, undefined, 0);
  return { race, playerSlot: 0, names, ai: makeAI(skills, names), kind: 'street' };
}

// ---- What a race was like -----------------------------------------------------------------------------------------

export type PlayerKind = NaiveName | 'rookie' | 'regular' | 'pro' | 'ace';
export interface RaceMeasure {
  readonly place: number; readonly wrecked: boolean; readonly finished: boolean;
  /** Player's time (s) and the winner's, the gap to the car just ahead and just behind at the end (s, ∞ if none). */
  readonly time: number; readonly winner: number; readonly ahead: number; readonly behind: number;
  /** First to last finisher (s), and P1 to P2. */
  readonly spread: number; readonly top2: number;
  /** Settled position swaps among all running cars, swaps of the lead, swaps the player made and suffered. */
  readonly overtakes: number; readonly leadChanges: number; readonly passesMade: number; readonly passesLost: number;
  /** AI-on-AI swaps (racing among the rivals themselves). */
  readonly aiOvertakes: number;
  /** Player rail or car hits above 6 m/s, damage and wall touches; AI hits above 6 m/s (whole field). */
  readonly hits: number; readonly damage: number; readonly walls: number; readonly aiHits: number;
  /** Mean km/h lost in the player's hits above 6 m/s (speed before minus the lowest speed in the next second). */
  readonly hitLoss: number;
  /** Ticks the player spent within 1 s of a rival (ahead or behind): racing someone. */
  readonly battleTicks: number;
  readonly ticks: number;
  /** Every car's final place, by slot. */
  readonly places: readonly number[];
  /** Swaps after the first 20 s (racing, not the start's scramble); AI mistakes and defensive moves (whole field). */
  readonly racingOvertakes: number; readonly aiMistakes: number; readonly aiDefences: number;
}
function makePlayer(kind: PlayerKind, slot: number, seed: number, ai: DriveAI): (race: DriveRace) => number {
  if (kind === 'rookie' || kind === 'regular') { const human = new HumanDriver(HUMAN_STYLES[kind], slot, seed); return race => human.control(race); }
  if (kind === 'pro' || kind === 'ace') {
    const own = new DriveAI(Array.from({ length: 8 }, (_, i) => i === slot ? { ...DRIVER_SKILLS[kind], lane: 0 } : DRIVER_SKILLS.club));
    return race => own.control(race, slot);
  }
  const naive = new NaiveDriver(NAIVE_STYLES[kind], slot, [0, -1.5, 1.5][seed % 3]!);
  void ai;
  return race => naive.control(race);
}
/** Race a chapter with `kind` driving the player's car to the end of the whole field. */
export function measureRace(setup: ChapterRace, kind: PlayerKind, seed = 0): RaceMeasure {
  const { race, playerSlot: player, ai } = setup, n = race.cars.length;
  const drive = makePlayer(kind, player, seed, ai);
  // Debounced order of each pair: +1 when i is ahead of j for SETTLE ticks, -1 when behind.
  const SETTLE = 30;
  const order = new Int8Array(n * n), streak = new Int32Array(n * n);
  let overtakes = 0, aiOvertakes = 0, passesMade = 0, passesLost = 0, leadChanges = 0, leader = -1, leaderStreak = 0, candidate = -1;
  let hits = 0, aiHits = 0, walls = 0, battle = 0, lossSum = 0, lossCount = 0, racingOvertakes = 0;
  const pending: { speed: number; until: number; low: number }[] = [];
  while (!race.done) {
    // The speed going into this tick: a hit's loss counts from before the step it happened in, not after it.
    const speedBefore = Math.hypot(race.cars[player]!.u, race.cars[player]!.v);
    race.step(race.cars.map(car => car.slot === player ? drive(race) : ai.control(race, car.slot)));
    const p = race.cars[player]!;
    for (const event of race.events) {
      if ((event.kind === 'wall' || event.kind === 'car') && event.strength > 6) {
        if (event.slot === player) { hits++; pending.push({ speed: speedBefore, until: race.tick + 30, low: Infinity }); } else aiHits++;
      }
      if (event.slot === player && event.kind === 'wall') walls++;
    }
    for (const hit of pending) hit.low = Math.min(hit.low, Math.hypot(p.u, p.v));
    while (pending.length && pending[0]!.until <= race.tick) { const hit = pending.shift()!; lossSum += Math.max(0, hit.speed - hit.low) * 3.6; lossCount++; }
    const racing = race.cars.map(car => car.status === DriveStatus.Racing);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (!racing[i] || !racing[j]) continue;
      const a = race.cars[i]!, b = race.cars[j]!, sign = a.s > b.s ? 1 : -1, k = i * n + j;
      if (Math.abs(a.s - b.s) < 0.5) continue;
      streak[k] = Math.sign(streak[k]!) === sign ? streak[k]! + sign : sign;
      if (Math.abs(streak[k]!) >= SETTLE && order[k] !== sign) {
        if (order[k] !== 0) {
          overtakes++;
          if (race.tick > 600) racingOvertakes++;
          if (i === player) { if (sign > 0) passesMade++; else passesLost++; }
          else if (j === player) { if (sign < 0) passesMade++; else passesLost++; }
          else aiOvertakes++;
        }
        order[k] = sign;
      }
    }
    // The lead: the first car across the line once anyone has finished (cars coasting on past the line no longer take
    // it), until then the furthest car still racing.
    let front = -1;
    for (const car of race.cars) if (car.status === DriveStatus.Finished && (front < 0 || car.finishTime < race.cars[front]!.finishTime)) front = car.slot;
    if (front < 0) for (const car of race.cars) if (car.status === DriveStatus.Racing && (front < 0 || car.s > race.cars[front]!.s)) front = car.slot;
    if (front === candidate) leaderStreak++; else { candidate = front; leaderStreak = 1; }
    if (leaderStreak >= SETTLE && candidate !== leader) { if (leader >= 0) leadChanges++; leader = candidate; }
    if (p.status === DriveStatus.Racing && race.cars.some(car => car !== p && car.status === DriveStatus.Racing && Math.abs(courseGap(race.course, p.s, car.s)) < Math.max(10, p.u))) battle++;
  }
  // A hit in the race's last second keeps the loss seen before the race ended.
  for (const hit of pending) { lossSum += Math.max(0, hit.speed - hit.low) * 3.6; lossCount++; }
  const ranks = race.ranking(), car = race.cars[player]!;
  const time = (c: typeof car) => c.status === DriveStatus.Finished ? c.finishTime / 30 : Infinity;
  const times = race.cars.map(time).filter(Number.isFinite).sort((a, b) => a - b);
  const mine = time(car);
  const ahead = Number.isFinite(mine) ? Math.min(...race.cars.filter(c => time(c) < mine).map(c => mine - time(c)), Infinity) : Infinity;
  const behind = Number.isFinite(mine) ? Math.min(...race.cars.filter(c => time(c) > mine && Number.isFinite(time(c))).map(c => time(c) - mine), Infinity) : Infinity;
  return { place: ranks[player]!, wrecked: car.status === DriveStatus.Wrecked, finished: car.status === DriveStatus.Finished,
    time: mine, winner: times[0] ?? Infinity, ahead, behind, spread: times.length > 1 ? times.at(-1)! - times[0]! : 0, top2: times.length > 1 ? times[1]! - times[0]! : Infinity,
    overtakes, leadChanges, passesMade, passesLost, aiOvertakes, hits, damage: car.damage.total, walls, aiHits,
    hitLoss: lossCount ? lossSum / lossCount : 0, battleTicks: battle, ticks: race.tick, places: ranks, racingOvertakes,
    aiMistakes: [...(ai.craft ?? new Map()).entries()].filter(([slot]) => slot !== player).reduce((sum, [, c]) => sum + c.late + c.early, 0),
    aiDefences: [...(ai.craft ?? new Map()).entries()].filter(([slot]) => slot !== player).reduce((sum, [, c]) => sum + c.defended, 0) };
}

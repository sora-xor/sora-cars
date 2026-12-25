import { CHAPTERS, storyObjective } from '../story';
import { cornerSpeed } from './ai';
import { courseCurvature } from './course';
import { carEffects } from './parts';
import { driverId } from './drivers';
import { DriveStatus, type DriveRace } from './race';

/** What the race HUD tells the player about the cars around it, beyond speed and place: the time to the car ahead and
 * the car behind (who they are), a place just won or lost, the final lap, and a story chapter's goal with how it
 * stands. Built from the race each tick; presentation only, never fed back into the simulation. */
export interface RaceFeed {
  readonly ahead?: { readonly name: string; readonly seconds: number };
  readonly behind?: { readonly name: string; readonly seconds: number };
  /** Places gained (positive) or lost at the last change, and seconds since it. */
  readonly moved?: { readonly by: number; readonly age: number };
  /** A moment worth a banner (the final lap, the last kilometre), and seconds since it began. */
  readonly banner?: { readonly ja: string; readonly en: string; readonly age: number };
  /** A story chapter's goal: met right now or not, and the gap that decides it. */
  readonly goal?: { readonly ja: string; readonly en: string; readonly met: boolean; readonly note: { readonly ja: string; readonly en: string } };
  /** In another car's slipstream (drag falls, the limiter rises with the garage's wind-tunnel body). */
  readonly slipstream: boolean;
  /** The next bend worth a word: one to brake for now, or a tight one close ahead to line up for. */
  readonly cue?: CornerCue;
}
/** A bend ahead: right (1) or left (−1), a hairpin (under 25 m radius), whether to brake for it now, and how far it is. */
export interface CornerCue { readonly side: number; readonly hairpin: boolean; readonly brake: boolean; readonly metres: number }

/** Share of the tyres' grip a keyboard driver can use in a bend and of the braking they manage: a margin under the
 * car's limit, since a key steers in steps (docs/driving-model.md). */
const CUE_CORNER = 0.85, CUE_BRAKE = 0.75;
/** The first bend the car could not take at its present speed if the driver reacted a third of a second from now and
 * then braked at a keyboard driver's share of the car's own grip: this car's tyres, its damage and the rain, on the
 * road's centre line (the racing line is gentler, so the cue errs early). Without one, a bend tighter than 120 m radius
 * within 95 m, to line up for. Until 2026-12-05 the Arcade cue assumed 0.95 g of grip, under half the stock car's,
 * and called for the brakes almost everywhere; the street cue compared headings 42 m apart, under a second's notice at
 * speed, and opposite bends of an S cancelled out. Presentation only. */
export function cornerCue(race: DriveRace, slot: number): CornerCue | undefined {
  const car = race.cars[slot];
  if (!car || car.status !== DriveStatus.Racing || car.u < 14) return undefined;
  const spec = race.specs[slot]!, effects = carEffects(car), rain = race.weather(race.tick).rain;
  const mu = spec.grip * effects.grip * (rain ? spec.rainGrip : 1) * CUE_CORNER, speed = car.u;
  const decel = 0.78 * mu * 9.81 * CUE_BRAKE, react = speed / 3;
  const reach = Math.min(450, speed * speed / (2 * decel) + react + 40);
  let line: CornerCue | undefined;
  for (let ahead = 0; ahead <= reach; ahead += 5) {
    const kappa = courseCurvature(race.course, car.s + ahead), k = Math.abs(kappa);
    if (k < 1 / 250) continue;
    const limit = cornerSpeed(spec, mu, kappa), reachable = Math.sqrt(limit * limit + 2 * decel * Math.max(0, ahead - react));
    if (speed > reachable * 1.02) {
      // Name the bend by its tightest point, a few samples on.
      let tightest = k;
      for (let more = ahead + 5; more <= ahead + 60; more += 5) {
        const next = courseCurvature(race.course, car.s + more);
        if (Math.sign(next) !== Math.sign(kappa) || Math.abs(next) < 1 / 250) break;
        tightest = Math.max(tightest, Math.abs(next));
      }
      return { side: Math.sign(kappa), hairpin: tightest > 1 / 25, brake: true, metres: ahead };
    }
    if (!line && ahead <= 95 && k > 1 / 120) line = { side: Math.sign(kappa), hairpin: k > 1 / 25, brake: false, metres: ahead };
  }
  return line;
}

/** A story chapter's goal as the HUD tracks it: a podium, and for the showdown also ahead of one rival's slot. */
export interface FeedGoal { readonly ja: string; readonly en: string; readonly podium: number; readonly ahead?: { readonly slot: number; readonly ja: string; readonly en: string } }

/** The goal a story chapter's race asks for (story.ts `storyObjectiveMet`): a podium, and in the harbor showdown (ID 10)
 * also ahead of 天宮 Toru, who starts in slot 7. The bread round (ID 17) is unranked: no goal on the HUD. */
export function storyFeedGoal(chapter: number): FeedGoal | undefined {
  const id = CHAPTERS[chapter]?.id;
  if (id === undefined || id === 17) return undefined;
  return { ...storyObjective(chapter), podium: 3, ...(id === 10 ? { ahead: { slot: 7, ja: '天宮', en: 'AMAMIYA' } } : {}) };
}

/** The kana reading drops; a story driver goes by the given name (空城（そらしろ）レイ → レイ), anyone else, a host club
 * or a local regular, in full. */
export function shortName(name: string): string {
  const plain = name.replace(/（.*?）/g, '').replace(/^YOU · /, ''), id = driverId(plain);
  const given = /^[一-鿿]{1,3}([゠-ヿ]{2,})$/.exec(plain);
  return given && (id && id !== 'local' || plain.startsWith('空本')) ? given[1]! : plain;
}
const BANNER_SECONDS = 3;

/** When each car first reached each distance, as a timing screen would read the gaps. */
export class GapClock {
  /** Furthest progress (m) of each car at each recorded tick. */
  readonly #best: number[][] = [];
  #first = 0;
  record(tick: number, progress: readonly number[]): void {
    if (!this.#best.length) this.#first = tick;
    progress.forEach((s, slot) => {
      const row = this.#best[slot] ??= [];
      row.push(Math.max(s, row.length ? row[row.length - 1]! : -Infinity));
    });
  }
  /** Seconds since car `leader` first reached the distance car `follower` has reached now; null before it has. */
  gap(leader: number, follower: number): number | null {
    const a = this.#best[leader], b = this.#best[follower];
    if (!a?.length || !b?.length) return null;
    const target = b[b.length - 1]!;
    if (a[a.length - 1]! < target) return null;
    // The leader was already past this spot when the clock started (a replay seek): unknown, not zero.
    if (a[0]! > target) return null;
    let low = 0, high = a.length - 1;
    while (low < high) { const mid = (low + high) >> 1; if (a[mid]! >= target) high = mid; else low = mid + 1; }
    // Between the two recorded ticks either side of the crossing.
    const before = low > 0 ? a[low - 1]! : a[0]!, after = a[low]!;
    const fraction = low > 0 && after > before ? (target - before) / (after - before) : 1;
    return (a.length - 1 - (low - 1 + fraction)) / 30;
  }
  get first(): number { return this.#first; }
}

export class RaceFeedTracker {
  readonly #clock = new GapClock();
  readonly #names: readonly string[];
  readonly #player: number;
  readonly #goal?: FeedGoal;
  #race?: DriveRace;
  #tick = -1;
  #ranks: number[] = [];
  #feed?: RaceFeed;
  #rank = 0; #moved?: { by: number; tick: number };
  #banner?: { ja: string; en: string; tick: number }; #lap = 0; #lastKm = false;
  constructor(names: readonly string[], player: number, goal?: FeedGoal) { this.#names = names.map(shortName); this.#player = player; this.#goal = goal; }

  /** Call once after every race step. */
  update(race: DriveRace): void {
    this.#clock.record(race.tick, race.cars.map(car => car.s));
    this.#race = race; this.#tick = race.tick; this.#ranks = race.ranking(); this.#feed = undefined;
    const car = race.cars[this.#player]!, rank = this.#ranks[this.#player]!;
    if (car.status === DriveStatus.Racing) {
      if (this.#rank && rank !== this.#rank && race.tick > 90) this.#moved = { by: this.#rank - rank, tick: race.tick };
      const course = race.course;
      if (course.laps > 1) {
        const lap = Math.min(course.laps, Math.floor(Math.max(0, car.s) / course.lapLength) + 1);
        if (lap === course.laps && this.#lap === course.laps - 1) this.#banner = { ja: 'ファイナルラップ', en: 'FINAL LAP', tick: race.tick };
        this.#lap = lap;
      } else if (!this.#lastKm && course.finish - car.s <= 1000 && course.finish > 3000) {
        this.#lastKm = true; this.#banner = { ja: 'ラスト1キロ', en: 'LAST KILOMETRE', tick: race.tick };
      }
    }
    this.#rank = rank;
  }

  /** Seconds car `follower` is behind car `leader`: their finishing times once both have taken the flag (the run-off
   * past the line is no race), otherwise when the leader passed the follower's spot. */
  #gap(race: DriveRace, leader: number, follower: number): number | null {
    const a = race.cars[leader]!, b = race.cars[follower]!;
    if (a.status === DriveStatus.Finished && b.status === DriveStatus.Finished) return Math.max(0, b.finishTime - a.finishTime) / 30;
    return this.#clock.gap(leader, follower);
  }

  feed(race: DriveRace, slipstream = false): RaceFeed {
    // Several presentation frames can share one simulation step. The camera
    // interpolates between them, but the timing feed always reads that step.
    const recorded = this.#race === race && this.#tick === race.tick;
    if (recorded && this.#feed) {
      if (this.#feed.slipstream !== slipstream) this.#feed = { ...this.#feed, slipstream };
      return this.#feed;
    }
    const ranks = recorded ? this.#ranks : race.ranking(), player = this.#player, me = race.cars[player]!, place = ranks[player]!;
    const running = (slot: number) => race.cars[slot]!.status !== DriveStatus.Wrecked;
    // The cars just ahead and just behind in the running order.
    const order = race.cars.map(car => car.slot).filter(running).sort((a, b) => ranks[a]! - ranks[b]! || a - b);
    const index = order.indexOf(player);
    const ahead = index > 0 ? order[index - 1]! : undefined, behind = index >= 0 && index < order.length - 1 ? order[index + 1]! : undefined;
    const gapAhead = ahead !== undefined ? this.#gap(race, ahead, player) : null;
    const gapBehind = behind !== undefined && me.status !== DriveStatus.Wrecked ? this.#gap(race, player, behind) : null;
    const age = (tick: number) => (race.tick - tick) / 30;
    let goal: RaceFeed['goal'];
    if (this.#goal) {
      const podium = this.#goal.podium, rival = this.#goal.ahead;
      const beatRival = !rival || ranks[rival.slot]! > place;
      const met = me.status !== DriveStatus.Wrecked && place <= podium && beatRival;
      const last = order[podium - 1], next = order[podium];
      let note: { ja: string; en: string };
      if (me.status === DriveStatus.Wrecked) note = { ja: 'リタイア', en: 'RETIRED' };
      else if (rival && !beatRival) {
        const gap = this.#gap(race, rival.slot, player);
        note = gap === null ? { ja: `${rival.ja}の前へ`, en: `GET AHEAD OF ${rival.en}` } : { ja: `${rival.ja}まで ${gap.toFixed(1)}秒`, en: `${gap.toFixed(1)} S TO ${rival.en}` };
      } else if (place > podium && last !== undefined) {
        const gap = this.#gap(race, last, player);
        note = gap === null ? { ja: `${podium}位を追え`, en: `CATCH P${podium}` } : { ja: `${podium}位まで ${gap.toFixed(1)}秒`, en: `${gap.toFixed(1)} S TO P${podium}` };
      } else {
        // The margin to the nearer car that would take the goal away: the first car off the podium, or in the showdown
        // the rival, whose pass alone loses the chapter.
        const off = next !== undefined ? this.#gap(race, player, next) : null;
        const chased = rival && rival.slot !== player ? this.#gap(race, player, rival.slot) : null;
        const gap = off === null ? chased : chased === null ? off : Math.min(off, chased);
        note = gap === null ? { ja: '圏内', en: 'ON TARGET' } : { ja: `圏内・後続 ${gap.toFixed(1)}秒`, en: `ON TARGET · ${gap.toFixed(1)} S CLEAR` };
      }
      goal = { ja: this.#goal.ja, en: this.#goal.en, met, note };
    }
    const cue = cornerCue(race, player);
    const feed: RaceFeed = {
      ...(ahead !== undefined && gapAhead !== null ? { ahead: { name: this.#names[ahead] ?? '', seconds: gapAhead } } : {}),
      ...(behind !== undefined && gapBehind !== null ? { behind: { name: this.#names[behind] ?? '', seconds: gapBehind } } : {}),
      ...(this.#moved && age(this.#moved.tick) < 2 ? { moved: { by: this.#moved.by, age: age(this.#moved.tick) } } : {}),
      ...(this.#banner && age(this.#banner.tick) < BANNER_SECONDS ? { banner: { ja: this.#banner.ja, en: this.#banner.en, age: age(this.#banner.tick) } } : {}),
      ...(goal ? { goal } : {}),
      ...(cue ? { cue } : {}),
      slipstream,
    };
    if (recorded) this.#feed = feed;
    return feed;
  }
}

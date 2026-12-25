import test from 'node:test';
import assert from 'node:assert/strict';
import { STOCK_TUNE } from '../src/game/tuned-engine';
import { cornerSpeed } from '../src/game/drive/ai';
import type { DriveCourse } from '../src/game/drive/course';
import { DriveRace, DriveStatus } from '../src/game/drive/race';
import { GamepadRumble, SILENT, carRumble, strongest } from '../src/game/drive/rumble';
import { GapClock, RaceFeedTracker, cornerCue, shortName } from '../src/game/drive/standings';
import { vehicleSpec } from '../src/game/drive/vehicle';

/** Just what the feed reads of a race: cars along the road, the clock, the course's laps and the order. */
class FakeRace {
  tick = 0;
  readonly events: never[] = [];
  readonly cars: { slot: number; s: number; u: number; status: DriveStatus; finishTime: number }[];
  constructor(readonly course: { laps: number; lapLength: number; finish: number }, starts: number[]) {
    this.cars = starts.map((s, slot) => ({ slot, s, u: 0, status: DriveStatus.Racing, finishTime: 0 }));
  }
  ranking(): number[] {
    const order = this.cars.map(car => car.slot).sort((a, b) => this.cars[b]!.s - this.cars[a]!.s || a - b), ranks: number[] = [];
    order.forEach((slot, index) => { ranks[slot] = index + 1; });
    return ranks;
  }
  /** One tick: every car moves on at its speed (m/s). */
  advance(speeds: number[]): void { this.tick++; this.cars.forEach((car, slot) => { car.s += speeds[slot]! / 30; }); }
}
const asRace = (fake: FakeRace) => fake as unknown as DriveRace;

test('interpolated HUD pictures share the recorded tick, never a different race or a stale slipstream', () => {
  const course = { laps: 3, lapLength: 1000, finish: 3000 };
  const race = new FakeRace(course, [0, 20, -30]), second = new FakeRace(course, [0, 20, -30]);
  const tracker = new RaceFeedTracker(['YOU', 'A', 'B'], 0);
  let rankings = 0;
  const rank = race.ranking.bind(race);
  race.ranking = () => { rankings++; return rank(); };
  tracker.update(asRace(race));
  const first = tracker.feed(asRace(race));
  assert.equal(first, tracker.feed(asRace(race)));
  assert.equal(tracker.feed(asRace(race), true).slipstream, true);
  assert.equal(first.slipstream, false);
  assert.equal(rankings, 1);
  assert.notEqual(tracker.feed(asRace(second), true), tracker.feed(asRace(race), true));
  race.advance([20, 20, 20]);
  tracker.update(asRace(race));
  assert.notEqual(tracker.feed(asRace(race)), first);
  assert.equal(rankings, 2);
});

test('story names shorten to the given name, everyone else stays whole', () => {
  assert.equal(shortName('空城（そらしろ）レイ'), 'レイ');
  assert.equal(shortName('YOU · 空本アキ'), 'アキ');
  assert.equal(shortName('天宮トオル'), 'トオル');
  assert.equal(shortName('日光クラブ'), '日光クラブ');
  assert.equal(shortName('明智平の常連'), '明智平の常連');
});

test('gaps read like a timing screen: the time since the car ahead passed the same spot', () => {
  const clock = new GapClock();
  // The leader is 20 m up the road at 20 m/s: one second ahead.
  for (let tick = 0; tick < 120; tick++) clock.record(tick, [tick * 20 / 30, 20 + tick * 20 / 30]);
  assert.ok(Math.abs(clock.gap(1, 0)! - 1) < 0.02, `gap ${clock.gap(1, 0)}`);
  assert.equal(clock.gap(0, 1), null, 'the follower has not reached where the leader is');
  // A clock started after the leader passed (a replay seek) does not know the gap yet.
  const late = new GapClock();
  for (let tick = 0; tick < 10; tick++) late.record(tick, [tick, 50 + tick]);
  assert.equal(late.gap(1, 0), null);
});

test('the feed names the cars either side, flashes a place won, and banners the final lap', () => {
  const race = new FakeRace({ laps: 3, lapLength: 1000, finish: 3000 }, [0, 20, -30]);
  const tracker = new RaceFeedTracker(['YOU · 空本アキ', '空城（そらしろ）レイ', '天宮トオル'], 0, { ja: '3位以内', en: 'FINISH ON THE PODIUM', podium: 1 });
  for (let t = 0; t < 150; t++) { race.advance([20, 20, 20]); tracker.update(asRace(race)); }
  let feed = tracker.feed(asRace(race));
  assert.equal(feed.ahead?.name, 'レイ'); assert.ok(Math.abs(feed.ahead!.seconds - 1) < 0.05);
  assert.equal(feed.behind?.name, 'トオル'); assert.ok(Math.abs(feed.behind!.seconds - 1.5) < 0.05);
  assert.equal(feed.moved, undefined);
  assert.equal(feed.goal?.met, false); assert.match(feed.goal!.note.en, /S TO P1$/);
  // A burst of speed past Rei: ▲1 for two seconds, and the goal turns green.
  while (race.cars[0]!.s <= race.cars[1]!.s + 5) { race.advance([30, 20, 20]); tracker.update(asRace(race)); }
  feed = tracker.feed(asRace(race));
  assert.equal(feed.moved?.by, 1);
  assert.equal(feed.goal?.met, true); assert.match(feed.goal!.note.en, /^ON TARGET/);
  for (let t = 0; t < 70; t++) { race.advance([20, 20, 20]); tracker.update(asRace(race)); }
  assert.equal(tracker.feed(asRace(race)).moved, undefined, 'the flash fades after two seconds');
  // Into the third lap: the banner shows for three seconds.
  assert.equal(tracker.feed(asRace(race)).banner, undefined);
  while (race.cars[0]!.s < 2000) { race.advance([30, 20, 20]); tracker.update(asRace(race)); }
  assert.equal(tracker.feed(asRace(race)).banner?.en, 'FINAL LAP');
  for (let t = 0; t < 95; t++) { race.advance([30, 20, 20]); tracker.update(asRace(race)); }
  assert.equal(tracker.feed(asRace(race)).banner, undefined);
});

test('a one-lap road banners the last kilometre, and the showdown goal tracks Toru', () => {
  const race = new FakeRace({ laps: 1, lapLength: 5000, finish: 5000 }, [3900, 3920, 3950]);
  const tracker = new RaceFeedTracker(['YOU', 'A', '天宮トオル'], 0, { ja: '3位以内 ＋ 天宮より先着', en: 'PODIUM + BEAT AMAMIYA', podium: 3, ahead: { slot: 2, ja: '天宮', en: 'AMAMIYA' } });
  for (let t = 0; t < 200; t++) { race.advance([20, 20, 20]); tracker.update(asRace(race)); }
  const feed = tracker.feed(asRace(race));
  assert.equal(feed.banner?.en, 'LAST KILOMETRE');
  assert.equal(feed.goal?.met, false, 'on the podium but behind Toru');
  assert.match(feed.goal!.note.en, /S TO AMAMIYA$/);
});

test('after the flag the gap is the difference in finishing times, not the run-off', () => {
  const race = new FakeRace({ laps: 1, lapLength: 1000, finish: 1000 }, [990, 980]);
  const tracker = new RaceFeedTracker(['A', 'YOU'], 1);
  for (let t = 0; t < 30; t++) { race.advance([20, 20]); tracker.update(asRace(race)); }
  Object.assign(race.cars[0]!, { status: DriveStatus.Finished, finishTime: 300 });
  Object.assign(race.cars[1]!, { status: DriveStatus.Finished, finishTime: 345 });
  // Both braking hard in the run-off: the timing screen still reads 1.5 s.
  for (let t = 0; t < 90; t++) { race.advance([2, 5]); tracker.update(asRace(race)); }
  assert.equal(tracker.feed(asRace(race)).ahead?.seconds, 1.5);
});

/** A 2 km test road: straight to `bendAt`, then a right-hander of `radius`. */
function bendCourse(bendAt: number, radius: number): DriveCourse {
  const n = 400;
  return { id: 'test-bend', topology: 'sprint', wraps: false, lapLength: 5 * n, laps: 1, finish: 5 * n, maxTicks: 3000,
    stations: Float64Array.from({ length: n + 1 }, (_, i) => i * 5),
    heading: Float64Array.from({ length: n + 1 }, (_, i) => Math.min(Math.PI, Math.max(0, i * 5 - bendAt) / radius)),
    halfWidth: new Float64Array(n + 1).fill(6), elevation: new Float64Array(n + 1), winding: Math.PI, railOffset: 0.52 };
}
function carAt(course: DriveCourse, s: number, speed: number): DriveRace {
  const race = new DriveRace({ course, specs: [vehicleSpec(STOCK_TUNE)], grid: [{ s, d: 0 }], props: [], weather: () => ({ rain: false, wind: 0 }) });
  race.cars[0]!.u = speed;
  return race;
}

test('the corner cue calls for the brakes from the car\'s own grip, not from a guess at 0.95 g', () => {
  const spec = vehicleSpec(STOCK_TUNE);
  // A 60 m right-hander 40 m ahead at 108 km/h: the stock car takes it on 85% of its grip, so no BRAKE (the old Arcade
  // cue, at 0.95 g, allowed 85 km/h here and called BRAKE)…
  const limit = cornerSpeed(spec, spec.grip * 0.85, 1 / 60);
  assert.ok(limit > 30, `85% of the stock car's grip holds ${(limit * 3.6).toFixed(0)} km/h on a 60 m radius`);
  const easy = cornerCue(carAt(bendCourse(200, 60), 160, 30), 0);
  assert.deepEqual(easy, { side: 1, hairpin: false, brake: false, metres: 40 });
  // …but well over that speed it is a bend to brake for, and a 20 m hairpin is named as one.
  const fast = cornerCue(carAt(bendCourse(200, 60), 120, limit * 1.6), 0);
  assert.equal(fast?.brake, true); assert.equal(fast?.side, 1);
  const hairpin = cornerCue(carAt(bendCourse(200, 20), 150, 40), 0);
  assert.equal(hairpin?.brake, true); assert.equal(hairpin?.hairpin, true);
  // A straight with nothing close: no cue at all. Below 50 km/h: no cue.
  assert.equal(cornerCue(carAt(bendCourse(1500, 60), 100, 40), 0), undefined);
  assert.equal(cornerCue(carAt(bendCourse(200, 20), 180, 10), 0), undefined);
});

test('rumble follows the car: a thump for a hit, a buzz for the tyres past their grip, nothing on a quiet straight', () => {
  const car = { slot: 0, status: DriveStatus.Racing, u: 30, slipFront: 0, slipRear: 0, drifting: false, wall: false, offroad: false, boosting: false };
  const quiet = { cars: [car], events: [] as { slot: number; kind: string; strength: number }[] } as unknown as DriveRace;
  assert.equal(carRumble(quiet, 0), SILENT);
  const hit = { cars: [car], events: [{ slot: 0, kind: 'wall', strength: 8 }, { slot: 1, kind: 'car', strength: 12 }] } as unknown as DriveRace;
  const thump = carRumble(hit, 0);
  assert.ok(thump.strong > 0.7 && thump.strong < 0.9 && thump.ms >= 180, JSON.stringify(thump));
  const washing = { cars: [{ ...car, slipFront: 0.22 }], events: [] } as unknown as DriveRace;
  assert.equal(carRumble({ cars: [{ ...car, slipFront: 0.12 }], events: [] } as unknown as DriveRace, 0), SILENT, 'ordinary hard cornering is quiet');
  assert.ok(carRumble(washing, 0).weak > 0.3 && carRumble(washing, 0).strong === 0);
  // The tail out in a drift the player asked for is not a warning.
  assert.equal(carRumble({ cars: [{ ...car, slipRear: 0.3, drifting: true }], events: [] } as unknown as DriveRace, 0), SILENT);
  assert.deepEqual(strongest(thump, carRumble(washing, 0)), { strong: thump.strong, weak: Math.max(thump.weak, carRumble(washing, 0).weak), ms: thump.ms });
});

test('the controller is not flooded: a steady feel refreshes every 60 ms, a harder hit cuts in at once', () => {
  const played: { strongMagnitude: number; weakMagnitude: number; duration: number }[] = [];
  let resets = 0;
  const pad = { vibrationActuator: { playEffect: (_: string, params: typeof played[number]) => { played.push(params); return Promise.resolve(); }, reset: () => { resets++; return Promise.resolve(); } } } as unknown as Gamepad;
  const rumble = new GamepadRumble(), buzz = { strong: 0, weak: 0.3, ms: 90 }, hit = { strong: 0.9, weak: 0.5, ms: 180 };
  rumble.apply(pad, buzz, 0); rumble.apply(pad, buzz, 30); rumble.apply(pad, buzz, 61);
  assert.equal(played.length, 2);
  rumble.apply(pad, hit, 70); assert.equal(played.length, 3);
  rumble.apply(pad, buzz, 100); assert.equal(played.length, 3, 'the hit plays out');
  // Silence lets the pulse run out by itself; only stop() cuts it.
  rumble.apply(pad, SILENT, 120); rumble.apply(pad, SILENT, 260); assert.equal(resets, 0);
  rumble.apply(pad, buzz, 270); assert.equal(played.length, 4, 'after silence a new feel plays at once');
  rumble.stop(pad); assert.equal(resets, 1);
  rumble.apply(undefined, hit, 300); assert.equal(played.length, 4, 'no pad, no rumble');
});

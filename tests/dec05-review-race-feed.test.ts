import test from 'node:test';
import assert from 'node:assert/strict';
import { DriveStatus, type DriveRace } from '../src/game/drive/race';
import { RaceFeedTracker } from '../src/game/drive/standings';

/** Just what the feed reads of a race (as tests/dec05-gameplay-hud.test.ts). */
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
  advance(speeds: number[]): void { this.tick++; this.cars.forEach((car, slot) => { car.s += speeds[slot]! / 30; }); }
}
const asRace = (fake: FakeRace) => fake as unknown as DriveRace;
const SHOWDOWN = { ja: '3位以内 ＋ 天宮より先着', en: 'PODIUM + BEAT AMAMIYA', podium: 3, ahead: { slot: 2, ja: '天宮', en: 'AMAMIYA' } };

test('the showdown goal’s margin is to the nearer threat: Toru right behind, not the first car off the podium', () => {
  // P1 far ahead, the player P2, Toru P3 a metre (0.05 s) behind, P4 three seconds back.
  const race = new FakeRace({ laps: 1, lapLength: 10000, finish: 10000 }, [1000, 1300, 999, 940]);
  const tracker = new RaceFeedTracker(['YOU', 'A', '天宮トオル', 'B'], 0, SHOWDOWN);
  for (let t = 0; t < 300; t++) { race.advance([20, 20, 20, 20]); tracker.update(asRace(race)); }
  const goal = tracker.feed(asRace(race)).goal!;
  assert.equal(goal.met, true);
  const margin = Number(/([\d.]+) S/.exec(goal.note.en)?.[1]);
  assert.ok(margin < 0.2, `a pass by Toru loses the chapter: ${goal.note.en}`);
  // With Toru well back the margin is the first car off the podium (B, P4, three seconds back), as before.
  const clear = new FakeRace({ laps: 1, lapLength: 10000, finish: 10000 }, [1000, 1300, 700, 940, 990]);
  const second = new RaceFeedTracker(['YOU', 'A', '天宮トオル', 'B', 'C'], 0, SHOWDOWN);
  for (let t = 0; t < 300; t++) { clear.advance([20, 20, 20, 20, 20]); second.update(asRace(clear)); }
  assert.match(second.feed(asRace(clear)).goal!.note.en, /^ON TARGET · 3\.0 S CLEAR$/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { InputTimeline } from '../src/game/input-timeline';
import { MAX_FRAME_SECONDS, TICK_SECONDS } from '../src/game/race-clock';
import { blendRace } from '../src/game/presentation';
import { createRace, copyRace, stepRace } from '../src/game/engine';
import { CONTROL } from '../src/game/rules';

const TICK_MS = TICK_SECONDS * 1000;
const RATES = [1000 / 60, 1000 / 30, 50, 1000 / 15, 100];

/** main.ts's local race loop: frames every `period` ms (the first at `phase`), each running the ticks up to the one that
 * holds the present; key changes arrive with the frame after them. Returns each tick's bits and the frame that ran it.
 * Real frames fall anywhere against the race's ticks, so the tests vary the phase. */
function race(period: number, changes: readonly { time: number; bits: number }[], until: number, phase = 0) {
  const input = new InputTimeline(); input.rebase(0);
  let accumulated = 0, last = 0, next = 0;
  const ticks: { bits: number; frame: number }[] = [];
  for (let clock = phase || period; clock <= until; clock += period) {
    while (next < changes.length && changes[next]!.time <= clock) { input.set(changes[next]!.bits, changes[next]!.time); next++; }
    accumulated += Math.min(MAX_FRAME_SECONDS, (clock - last) / 1000); last = clock;
    while (accumulated > 0) { accumulated -= TICK_SECONDS; ticks.push({ bits: input.tick(clock - accumulated * 1000, clock), frame: clock }); }
  }
  return ticks;
}
const phaseOf = (i: number, period: number) => (i * 7.919) % period + 0.37;
const press = (at: number, held: number, bits = CONTROL.left) => [{ time: at, bits }, { time: at + held, bits: 0 }];
const count = (ticks: readonly { bits: number }[], bit: number) => ticks.filter(tick => tick.bits & bit).length;

test('every tap reaches the race at any frame rate, however short', () => {
  for (const period of RATES) for (const held of [2, 10, 20, 30]) for (let i = 0; i < 40; i++) {
    const at = 500 + i * 7.3;
    const n = count(race(period, press(at, held), 1500, phaseOf(i, period)), CONTROL.left);
    assert.ok(n >= 1 && n <= 2, `${held} ms tap at ${at.toFixed(1)} ms, frames ${period.toFixed(1)} ms: ${n} ticks`);
  }
});

test('a hold is raced for its length to the nearest tick, the same at 60 fps and at 10 fps', () => {
  for (const held of [60, 100, 140, 240, 500]) {
    const means: number[] = [];
    for (const period of RATES) {
      const errors: number[] = [];
      let over = 0;
      for (let i = 0; i < 60; i++) {
        const at = 400 + i * 1.7, n = count(race(period, press(at, held), 1500, phaseOf(i, period)), CONTROL.left);
        const nearest = Math.max(1, Math.round((at + held - at) / TICK_MS));
        // The first tick may start before the press, and a tick simulated past the present may end after the release.
        assert.ok(n >= nearest && n <= nearest + 2, `${held} ms at ${at.toFixed(1)}, ${period.toFixed(1)} ms frames: ${n} ticks`);
        if (n === nearest + 2) over++;
        errors.push(n * TICK_MS - held);
      }
      assert.ok(over <= 6, `${held} ms, ${period.toFixed(1)} ms frames: ${over} of 60 presses raced two ticks long`);
      means.push(errors.reduce((a, b) => a + b, 0) / errors.length);
    }
    // On average the same at every frame rate (within half a tick).
    assert.ok(Math.max(...means) - Math.min(...means) <= TICK_MS / 2, `${held} ms: mean error by rate ${means.map(m => m.toFixed(1))}`);
  }
});

test('a press is raced from the tick that holds it or the one after, never later', () => {
  for (const period of RATES) for (let i = 0; i < 50; i++) {
    const at = 600.2 + i * 3.1, ticks = race(period, press(at, 120), 1500, phaseOf(i, period));
    const first = ticks.findIndex(tick => tick.bits & CONTROL.left), holding = Math.ceil(at / TICK_MS) - 1;
    assert.ok(first === holding || first === holding + 1, `press at ${at.toFixed(1)}, frames ${period.toFixed(1)}: tick ${first}, holds ${holding}`);
    // And it is in the race by the first frame after the press that runs a tick.
    const frame = ticks.find(tick => tick.frame >= at)!.frame;
    assert.ok(ticks[first]!.frame <= frame + (period < TICK_MS ? TICK_MS : 0) + 1e-9, `press at ${at.toFixed(1)}: raced at ${ticks[first]!.frame}, frame ${frame}`);
  }
});

test('a reversal inside one tick steers the new way; holding one way and tapping the other cancels for that tick', () => {
  const input = new InputTimeline(); input.rebase(0);
  input.set(CONTROL.left, 0);
  assert.equal(input.tick(TICK_MS, 100), CONTROL.left);
  input.set(0, 40); input.set(CONTROL.right, 45);
  assert.equal(input.tick(TICK_MS * 2, 100), CONTROL.right, 'left let go and right pressed: right');
  input.set(CONTROL.right | CONTROL.left, 80); input.set(CONTROL.right, 85);
  assert.equal(input.tick(TICK_MS * 3, 100), CONTROL.right | CONTROL.left, 'a left tap while right stays down reaches the race');
  assert.equal(input.tick(TICK_MS * 4, 200), CONTROL.right);
});

test('a tick simulated past the present holds the keys down now; a later release ends at the next tick', () => {
  const input = new InputTimeline(); input.rebase(0);
  input.set(CONTROL.right, 10);
  // The frame at 20 ms runs the tick to 33.3 ms: right is down now, so it is held to the tick's end.
  assert.equal(input.tick(TICK_MS, 20), CONTROL.right);
  input.set(0, 25);
  assert.equal(input.tick(TICK_MS * 2, 50), 0, 'released after the first tick was read: the next tick is straight');
});

test('changes stamped before what a tick already read count at once; rebase forgets taps but keeps held keys', () => {
  const input = new InputTimeline(); input.rebase(0);
  assert.equal(input.tick(TICK_MS, 40), 0);
  input.set(CONTROL.left, 20); input.set(0, 22);
  assert.equal(input.tick(TICK_MS * 2, 80), CONTROL.left, 'a late tap reaches the next tick');
  input.set(CONTROL.brake, 90); input.set(0, 95); input.set(CONTROL.throttle, 100);
  input.rebase(1000);
  assert.equal(input.tick(1000 + TICK_MS, 1010), CONTROL.throttle, 'the brake tap before the rebase is dropped; throttle is still held');
  assert.equal(input.held, CONTROL.throttle);
});

test('a press whose events a busy page handles late is raced late, for as long as it was held', () => {
  const input = new InputTimeline(); input.rebase(0);
  const frames = [TICK_MS, TICK_MS * 2, TICK_MS * 3, TICK_MS * 4];
  for (const frame of frames) assert.equal(input.tick(frame, frame), 0);
  // A 100 ms press at 10-110 ms whose keydown and keyup both arrive after the ticks have read to 133 ms.
  input.set(CONTROL.left, 10); input.set(0, 110);
  const ticks: number[] = [];
  for (let k = 5; k <= 10; k++) ticks.push(input.tick(TICK_MS * k, TICK_MS * k));
  assert.deepEqual(ticks.map(bits => bits & CONTROL.left ? 1 : 0), [1, 1, 1, 0, 0, 0], 'three ticks, from the next one');
  // A keydown handled late but its keyup on time: still the press's own length.
  input.set(CONTROL.right, 300); input.set(0, 400);
  const rest: number[] = [];
  for (let k = 11; k <= 18; k++) rest.push(input.tick(TICK_MS * k, TICK_MS * k + 1));
  assert.equal(rest.filter(bits => bits & CONTROL.right).length, 3, 'a 100 ms press is three ticks');
});

test('a long stall is raced from its end, and taps during it still reach the race', () => {
  const ticks = race(500, press(300, 20), 2000);
  assert.ok(count(ticks, CONTROL.left) >= 1, 'a tap inside a half-second stall is raced');
  // Beyond MAX_FRAME_SECONDS the race does not catch up: 4 frames of 0.5 s race 4 × 0.25 s.
  assert.ok(Math.abs(ticks.length - 4 * MAX_FRAME_SECONDS / TICK_SECONDS) <= 1, `${ticks.length} ticks`);
});

test('blendRace draws a local race between its last two ticks and never mixes unrelated states', () => {
  const before = createRace(0, 8);
  stepRace(before, Array(8).fill(CONTROL.throttle));
  const previous = copyRace(before);
  stepRace(before, Array(8).fill(CONTROL.throttle));
  previous.cars[0]!.heading = Math.PI - 0.1; before.cars[0]!.heading = -Math.PI + 0.1;
  const snapshot = copyRace(before);
  const half = blendRace(previous, before, 0.5);
  assert.ok(half.cars[1]!.progress > previous.cars[1]!.progress && half.cars[1]!.progress < before.cars[1]!.progress);
  assert.ok(Math.abs(Math.abs(half.cars[0]!.heading!) - Math.PI) < 1e-9, 'heading turns the short way round');
  assert.deepEqual(before, snapshot, 'the race state is not changed');
  assert.equal(blendRace(previous, before, 1), before);
  assert.equal(blendRace(null, before, 0.5), before);
  const restarted = createRace(0, 8);
  assert.equal(blendRace(previous, restarted, 0.5), restarted, 'a restart is not blended with the old race');
});

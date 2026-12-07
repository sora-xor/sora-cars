import test from 'node:test';
import assert from 'node:assert/strict';
import { InputTimeline } from '../src/game/input-timeline';
import { MAX_FRAME_SECONDS, TICK_SECONDS, tickDue } from '../src/game/race-clock';
import { blendRace } from '../src/game/presentation';
import { createRace, copyRace, stepRace } from '../src/game/engine';
import { CONTROL } from '../src/game/rules';

const TICK_MS = TICK_SECONDS * 1000;
const RATES = [1000 / 60, 1000 / 30, 50, 1000 / 15, 100];

/** main.ts's local race loop over the given frame times: each frame runs the ticks up to the one that holds the
 * present; key changes arrive with the frame after them. Returns each tick's bits and the frame that ran it. */
function raceFrames(frames: readonly number[], changes: readonly { time: number; bits: number }[]) {
  const input = new InputTimeline(); input.rebase(0);
  let accumulated = 0, last = 0, next = 0;
  const ticks: { bits: number; frame: number }[] = [];
  for (const clock of frames) {
    while (next < changes.length && changes[next]!.time <= clock) { input.set(changes[next]!.bits, changes[next]!.time); next++; }
    accumulated += Math.min(MAX_FRAME_SECONDS, (clock - last) / 1000); last = clock;
    while (tickDue(accumulated)) { accumulated -= TICK_SECONDS; ticks.push({ bits: input.tick(clock - accumulated * 1000, clock), frame: clock }); }
  }
  return ticks;
}
/** Frames every `period` ms (the first at `phase`). Real frames fall anywhere against the race's ticks, so the tests
 * vary the phase. */
function race(period: number, changes: readonly { time: number; bits: number }[], until: number, phase = 0) {
  const frames: number[] = [];
  for (let clock = phase || period; clock <= until; clock += period) frames.push(clock);
  return raceFrames(frames, changes);
}
const phaseOf = (i: number, period: number) => (i * 7.919) % period + 0.37;
const press = (at: number, held: number, bits: number = CONTROL.left) => [{ time: at, bits }, { time: at + held, bits: 0 }];
const count = (ticks: readonly { bits: number }[], bit: number) => ticks.filter(tick => tick.bits & bit).length;

test('every tap reaches the race at any frame rate, however short', () => {
  for (const period of RATES) for (const held of [2, 10, 20, 30]) for (let i = 0; i < 40; i++) {
    const at = 500 + i * 7.3;
    const n = count(race(period, press(at, held), 1500, phaseOf(i, period)), CONTROL.left);
    assert.ok(n >= 1 && n <= 2, `${held} ms tap at ${at.toFixed(1)} ms, frames ${period.toFixed(1)} ms: ${n} ticks`);
  }
});

test('a hold is raced for its length within a tick, on average the same at every frame rate', () => {
  for (const held of [42, 60, 80, 100, 140, 240, 500]) {
    const exact = held / TICK_MS;
    for (const period of RATES) {
      const counts: number[] = [];
      for (let i = 0; i < 90; i++) {
        const at = 400 + i * 1.7;
        counts.push(count(race(period, press(at, held), 1500, phaseOf(i, period)), CONTROL.left));
      }
      // The tick raced while the key was still down (its release not yet known) may make one more than the nearest;
      // the same press is never raced two different lengths more than a tick apart.
      const low = Math.min(...counts), high = Math.max(...counts), mean = counts.reduce((a, b) => a + b, 0) / counts.length;
      assert.ok(low >= Math.floor(exact) && high <= Math.ceil(exact) + 1 && high - low <= 1,
        `${held} ms, ${period.toFixed(1)} ms frames: ${low}-${high} ticks`);
      assert.ok(Math.abs(mean - exact) <= 0.3, `${held} ms, ${period.toFixed(1)} ms frames: ${mean.toFixed(2)} ticks on average for ${exact.toFixed(2)}`);
    }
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

test('taps after GO in the frame that crosses it are raced, and a key pressed after GO counts from its press', () => {
  const input = new InputTimeline(); input.rebase(0);
  // GO at 20 ms; the next frame comes at 100 ms with a tap at 40-65 ms and a press from 90 ms still held.
  input.set(CONTROL.left, 40); input.set(0, 65); input.set(CONTROL.right, 90);
  input.rebase(20);
  const ticks = [53.3, 86.7, 120].map(end => input.tick(end, 100));
  // The tap came in the second half of the first tick after GO, so it is raced in the next one.
  assert.deepEqual(ticks, [0, CONTROL.left, CONTROL.right], 'the tap is raced, the press from the tick that holds it');
  // Keys already down at GO count from GO; taps before it are forgotten.
  const start = new InputTimeline(); start.rebase(0);
  start.set(CONTROL.throttle, 5); start.set(CONTROL.throttle | CONTROL.left, 10); start.set(CONTROL.throttle, 12);
  start.rebase(20);
  assert.equal(start.tick(53.3, 100), CONTROL.throttle);
});

test('two taps are two ticks, and taps one way then the other are raced in order, at any frame rate', () => {
  for (const period of RATES) for (let i = 0; i < 30; i++) {
    const at = 400 + i * 3.3, phase = phaseOf(i, period);
    const twice = race(period, [...press(at, 4), ...press(at + 8, 4)], 1500, phase);
    assert.equal(count(twice, CONTROL.left), 2, `two taps at ${at.toFixed(1)}, ${period.toFixed(1)} ms frames`);
    const ticks = race(period, [...press(at, 6), ...press(at + 16, 5, CONTROL.right)], 1500, phase);
    const steering = ticks.map(tick => tick.bits & (CONTROL.left | CONTROL.right)).filter(bits => bits);
    assert.deepEqual(steering, [CONTROL.left, CONTROL.right], `left then right tap at ${at.toFixed(1)}, ${period.toFixed(1)} ms frames`);
    // A tap one way then a hold the other: the tap first, then the hold.
    const turn = race(period, [{ time: at, bits: CONTROL.left }, { time: at + 6, bits: 0 }, { time: at + 12, bits: CONTROL.right }, { time: at + 212, bits: 0 }], 1500, phase);
    const first = turn.findIndex(tick => tick.bits & (CONTROL.left | CONTROL.right));
    assert.equal(turn[first]!.bits & (CONTROL.left | CONTROL.right), CONTROL.left, `tap then hold at ${at.toFixed(1)}, ${period.toFixed(1)} ms frames`);
    assert.ok(Math.abs(count(turn, CONTROL.right) - 6) <= 1, `the 200 ms hold the other way: ${count(turn, CONTROL.right)} ticks`);
  }
});

test('a key held through a stall the race skips does not steer afterwards for the time skipped', () => {
  const frames: number[] = [];
  for (let t = 1000 / 60; t < 1000; t += 1000 / 60) frames.push(t);
  frames.push(6000);
  for (let t = 6000 + 1000 / 60; t < 7000; t += 1000 / 60) frames.push(t);
  // Held 4 s inside a 5 s stall: it counts as a tap.
  const inside = raceFrames(frames, press(1100, 4000));
  assert.ok(count(inside, CONTROL.left) <= 2, `${count(inside, CONTROL.left)} ticks`);
  assert.equal(inside.filter(tick => tick.frame > 6000 + 1000 / 30 && tick.bits & CONTROL.left).length, 0, 'no steering after the stall');
  // Held from before the stall to a release inside it: the steering ends with the stall.
  const across = raceFrames(frames, press(500, 3000));
  assert.equal(across.filter(tick => tick.frame > 6000 + 1000 / 30 && tick.bits & CONTROL.left).length, 0);
  // Held from before the stall and on after it: steering resumes with the race and ends at the release.
  const through = raceFrames(frames, press(500, 6000));
  const after = through.filter(tick => tick.frame > 6000);
  assert.ok(Math.abs(count(after, CONTROL.left) - 15) <= 2, `${count(after, CONTROL.left)} ticks after the stall`);
});

test('float residue is not a tick: a frame lined up with the ticks does not run the next one early', () => {
  let accumulated = 0.1;
  for (let k = 0; k < 3; k++) accumulated -= TICK_SECONDS;
  assert.ok(accumulated > 0, 'the residue this guards against');
  assert.equal(tickDue(accumulated), false);
  assert.equal(tickDue(0.001), true);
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

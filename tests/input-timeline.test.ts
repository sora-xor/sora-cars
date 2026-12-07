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
 * present; key changes arrive with the frame after them, or (`lag`) with the frame whose callback runs after them,
 * `lag(i)` ms after frame i's time, when the newest tick samples the keys. Returns each tick's bits, its frame and
 * end, and when its callback ran. */
function raceFrames(frames: readonly number[], changes: readonly { time: number; bits: number }[], lag: (frame: number) => number = () => 0) {
  const input = new InputTimeline(); input.rebase(0);
  let accumulated = 0, last = 0, next = 0;
  const ticks: { bits: number; frame: number; end: number; seen: number }[] = [];
  frames.forEach((clock, i) => {
    const seen = clock + lag(i);
    while (next < changes.length && changes[next]!.time <= seen) { input.set(changes[next]!.bits, changes[next]!.time); next++; }
    accumulated += Math.min(MAX_FRAME_SECONDS, (clock - last) / 1000); last = clock;
    while (tickDue(accumulated)) { accumulated -= TICK_SECONDS; const end = clock - accumulated * 1000; ticks.push({ bits: input.tick(end, clock, seen), frame: clock, end, seen }); }
  });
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

test('a hold is raced for its length on average at every frame rate, nearly always to the tick below or above', () => {
  // Also frame rates that do not divide into 30 Hz (24, 40, 43 fps). A press just over a tick can average up to a fifth
  // of a tick long there: one that falls between two samples is owed a tick, so that no tap is lost.
  for (const held of [34, 42, 60, 80, 100, 140, 240, 500]) {
    const exact = held / TICK_MS, whole = Math.abs(exact - Math.round(exact)) < 1e-6;
    const low = whole ? Math.round(exact) : Math.floor(exact), high = whole ? Math.round(exact) : Math.ceil(exact);
    for (const period of [...RATES, 1000 / 24, 25, 1000 / 43]) {
      const counts: number[] = [];
      for (let i = 0; i < 120; i++) counts.push(count(race(period, press(400 + i * 1.7, held), 1500, phaseOf(i, period)), CONTROL.left));
      const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
      const near = counts.filter(n => n >= low && n <= high).length;
      assert.ok(counts.every(n => Math.abs(n - exact) < 2), `${held} ms, ${period.toFixed(1)} ms frames: ${Math.min(...counts)}-${Math.max(...counts)} ticks`);
      assert.ok(Math.abs(mean - exact) <= (held < 2 * TICK_MS ? 0.25 : 0.1), `${held} ms, ${period.toFixed(1)} ms frames: ${mean.toFixed(2)} ticks on average for ${exact.toFixed(2)}`);
      // Exact multiples of a tick have one nearest count (at 24 fps a third of them are a tick more or less); others two.
      // At 30 and 60 fps always the nearest.
      const always = RATES.slice(0, 2).includes(period) && !whole;
      assert.ok(near >= counts.length * (always ? 1 : whole ? 0.6 : 0.85), `${held} ms, ${period.toFixed(1)} ms frames: ${near} of ${counts.length} to the tick below or above`);
    }
  }
});

test('a press is in the first frame after it that runs a tick, in the tick that holds it or the next', () => {
  for (const period of RATES) for (let i = 0; i < 50; i++) {
    const at = 600.2 + i * 3.1, ticks = race(period, press(at, 120), 1500, phaseOf(i, period));
    const first = ticks.findIndex(tick => tick.bits & CONTROL.left), holding = Math.ceil(at / TICK_MS) - 1;
    assert.ok(first === holding || first === holding + 1, `press at ${at.toFixed(1)}, frames ${period.toFixed(1)}: tick ${first}, holds ${holding}`);
    const frame = ticks.find(tick => tick.frame >= at)!.frame;
    assert.equal(ticks[first]!.frame, frame, `press at ${at.toFixed(1)}, frames ${period.toFixed(1)}`);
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

test('the tick that holds the present takes the keys held now; a later release ends at the next tick', () => {
  const input = new InputTimeline(); input.rebase(0);
  input.set(CONTROL.right, 10);
  // The frame at 20 ms runs the tick to 33.3 ms: right is down now, so it is held to the tick's end.
  assert.equal(input.tick(TICK_MS, 20), CONTROL.right);
  input.set(0, 25);
  assert.equal(input.tick(TICK_MS * 2, 50), 0, 'released after the first tick was read: the next tick is straight');
});

test('a key handed over after the frame time but before its callback runs is in that frame\'s newest tick', () => {
  // The frame's time is 100 ms; its callback runs at 108 ms, after a press stamped 103 ms was handed over.
  const input = new InputTimeline(); input.rebase(0);
  assert.equal(input.tick(TICK_MS * 3, 100), 0);
  input.set(CONTROL.left, 103);
  assert.equal(input.tick(TICK_MS * 4, 100, 108), CONTROL.left);
  // Not a change stamped after the tick's end: that belongs to the next tick.
  const late = new InputTimeline(); late.rebase(0);
  late.set(CONTROL.right, TICK_MS + 5);
  assert.equal(late.tick(TICK_MS, 30), 0);
  assert.equal(late.tick(TICK_MS * 2, 60), CONTROL.right);
  // At 60 fps with callbacks 0-15 ms after the frames' times: a press held at a callback is raced in that frame's
  // newest tick, unless that tick ended before the callback ran (then in the next).
  for (let i = 0; i < 200; i++) {
    const frames = Array.from({ length: 60 }, (_, k) => 7 + k * 1000 / 60), lags = frames.map((_, k) => (k * 7.31 + i) % 15);
    const at = 300 + i * 2.37, ticks = raceFrames(frames, press(at, 150), k => lags[k]!);
    const seen = ticks.filter(tick => tick.seen >= at), newest = seen.filter(tick => tick.frame === seen[0]!.frame).at(-1)!;
    const raced = ticks.find(tick => tick.bits & CONTROL.left)!;
    if (newest.end > newest.seen) assert.equal(raced, newest, `press at ${at.toFixed(1)}: frame ${newest.frame.toFixed(1)} seen ${newest.seen.toFixed(1)}`);
    else assert.ok(ticks.indexOf(raced) <= ticks.indexOf(newest) + 1, `press at ${at.toFixed(1)}`);
  }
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

test('key events a busy page hands over late count from then: never lost, never raced before they arrived', () => {
  const input = new InputTimeline(); input.rebase(0);
  for (let k = 1; k <= 4; k++) assert.equal(input.tick(TICK_MS * k, TICK_MS * k), 0);
  // A press at 10-110 ms whose keydown and keyup both arrive after the ticks have taken 116.7 ms: a tap.
  input.set(CONTROL.left, 10); input.set(0, 110);
  const ticks: number[] = [];
  for (let k = 5; k <= 8; k++) ticks.push(input.tick(TICK_MS * k, TICK_MS * k));
  assert.deepEqual(ticks.map(bits => bits & CONTROL.left ? 1 : 0), [1, 0, 0, 0]);
  // A keydown handed over late, its keyup on time: raced from its arrival to the release.
  input.set(CONTROL.right, 230); input.set(0, 330);
  const rest: number[] = [];
  for (let k = 9; k <= 14; k++) rest.push(input.tick(TICK_MS * k, TICK_MS * k + 1));
  const right = rest.filter(bits => bits & CONTROL.right).length;
  assert.ok(right >= 2 && right <= 3, `${right} ticks`);
  // Events stamped before the race last started count only for what they leave held.
  const start = new InputTimeline(); start.rebase(0);
  start.rebase(100);
  start.set(CONTROL.left, 20); start.set(0, 90); start.set(CONTROL.throttle, 95);
  assert.equal(start.tick(100 + TICK_MS, 140), CONTROL.throttle, 'a countdown tap handed over after GO is not raced');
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
    const three = race(period, [...press(at, 2), ...press(at + 4, 2, CONTROL.right), ...press(at + 8, 2)], 1500, phase);
    assert.deepEqual(three.map(tick => tick.bits & (CONTROL.left | CONTROL.right)).filter(bits => bits), [CONTROL.left, CONTROL.right, CONTROL.left], `three taps at ${at.toFixed(1)}, ${period.toFixed(1)} ms frames`);
    // A tap one way then a hold the other: the tap first, then the hold.
    const turn = race(period, [{ time: at, bits: CONTROL.left }, { time: at + 6, bits: 0 }, { time: at + 12, bits: CONTROL.right }, { time: at + 212, bits: 0 }], 1500, phase);
    const first = turn.findIndex(tick => tick.bits & (CONTROL.left | CONTROL.right));
    assert.equal(turn[first]!.bits & (CONTROL.left | CONTROL.right), CONTROL.left, `tap then hold at ${at.toFixed(1)}, ${period.toFixed(1)} ms frames`);
    assert.ok(Math.abs(count(turn, CONTROL.right) - 6) <= 1, `the 200 ms hold the other way: ${count(turn, CONTROL.right)} ticks`);
  }
});

test('a tap the other way while a key is held is raced with it, or not at all once that key is let go', () => {
  // Held left 0-70 ms, right tapped at 55-60 ms, one frame at 100 ms: right was only ever down together with left.
  const late = new InputTimeline(); late.rebase(0);
  late.set(CONTROL.left, 0); late.set(CONTROL.left | CONTROL.right, 55); late.set(CONTROL.left, 60); late.set(0, 70);
  assert.deepEqual([1, 2, 3, 4].map(k => late.tick(TICK_MS * k, 100 + (k > 3 ? 100 : 0))), [CONTROL.left, CONTROL.left, 0, 0]);
  // Held right throughout, left tapped: both for a tick (straight), then right again.
  const held = new InputTimeline(); held.rebase(0);
  held.set(CONTROL.right, 0); held.set(CONTROL.right | CONTROL.left, 20); held.set(CONTROL.right, 24);
  assert.deepEqual([1, 2, 3].map(k => held.tick(TICK_MS * k, 100)), [CONTROL.right, CONTROL.right | CONTROL.left, CONTROL.right]);
});

test('a gamepad flick one way then the other, read once a frame, is raced as it was made', () => {
  // Left held; frames at 1, 17.7 and 34.4 ms read left, right and nothing. The middle frame runs no tick.
  const steer = (ticks: readonly { bits: number }[]) => ticks.map(tick => tick.bits & (CONTROL.left | CONTROL.right)).filter(bits => bits);
  const frames = [1, 17.7, 34.4, 51.1, 67.8, 84.5, 101.2];
  for (const [held, flick] of [[CONTROL.left, CONTROL.right], [CONTROL.right, CONTROL.left]]) {
    const ticks = raceFrames(frames, [{ time: 1, bits: held }, { time: 17.7, bits: flick }, { time: 34.4, bits: 0 }]);
    assert.deepEqual(steer(ticks), [held, flick], 'the flick the other way is raced');
  }
  // Left, then both, then nothing: right was only ever down together with left, so it never steers alone.
  const both = raceFrames(frames, [{ time: 1, bits: CONTROL.left }, { time: 17.7, bits: CONTROL.left | CONTROL.right }, { time: 34.4, bits: 0 }]);
  assert.ok(!both.some(tick => (tick.bits & (CONTROL.left | CONTROL.right)) === CONTROL.right), steer(both).join(' '));
});

test('a tap made against a steering key is dropped once that key is let go, even if it is pressed again', () => {
  // Left held from GO, right tapped at 20-24 ms, left let go at 25 and pressed again at 27; one frame at 100 ms.
  const again = new InputTimeline(); again.rebase(0);
  again.set(CONTROL.left, 0); again.set(CONTROL.left | CONTROL.right, 20); again.set(CONTROL.left, 24); again.set(0, 25); again.set(CONTROL.left, 27);
  assert.deepEqual([1, 2, 3].map(k => again.tick(TICK_MS * k, 100)), [CONTROL.left, CONTROL.left, CONTROL.left]);
  // Right tapped at 20-22 ms under left, left let go at 24, right held 26-51: the hold is raced, once.
  const hold = new InputTimeline(); hold.rebase(0);
  hold.set(CONTROL.left, 0); hold.set(CONTROL.left | CONTROL.right, 20); hold.set(CONTROL.left, 22); hold.set(0, 24); hold.set(CONTROL.right, 26); hold.set(0, 51);
  assert.deepEqual([1, 2, 3].map(k => hold.tick(TICK_MS * k, 100)), [CONTROL.left, CONTROL.right, 0]);
});

test('changes handed over late in one batch keep their order', () => {
  // After the tick that read 16.7 ms, a left tap stamped 1-5 ms and right pressed at 10 ms arrive together.
  const input = new InputTimeline(); input.rebase(0);
  assert.equal(input.tick(TICK_MS, TICK_MS / 2), 0);
  input.set(CONTROL.left, 1); input.set(0, 5); input.set(CONTROL.right, 10);
  assert.deepEqual([2, 3].map(k => input.tick(TICK_MS * k, 50 + k)), [CONTROL.left, CONTROL.right], 'the tap first, then the press after it');
  // Throttle pressed, two left taps, throttle let go, all in one late batch: throttle with the first tap.
  const batch = new InputTimeline(); batch.rebase(0);
  assert.equal(batch.tick(TICK_MS, TICK_MS / 2), 0);
  const t = CONTROL.throttle, l = CONTROL.left;
  batch.set(t, 2); batch.set(t | l, 3); batch.set(t, 4); batch.set(t | l, 5); batch.set(t, 6); batch.set(0, 7);
  assert.deepEqual([2, 3, 4].map(k => batch.tick(TICK_MS * k, TICK_MS * k)), [t | l, l, 0]);
});

test('taps of other keys do not hold back a steering tap, and a steering key pressed after a tap waits for it', () => {
  const steer = (bits: number) => bits & (CONTROL.left | CONTROL.right);
  // GO at 0, one frame at 100 ms: throttle tapped twice, left tapped, then right held 13-22 ms.
  const input = new InputTimeline(); input.rebase(0);
  const t = CONTROL.throttle, l = CONTROL.left, r = CONTROL.right;
  input.set(t, 1); input.set(0, 3); input.set(t, 5); input.set(0, 7); input.set(l, 9); input.set(0, 11); input.set(r, 13); input.set(0, 22);
  assert.deepEqual([1, 2, 3].map(k => steer(input.tick(TICK_MS * k, 100))).filter(bits => bits), [l, r]);
  // Left tapped 1-3 ms, right pressed at 5, left pressed again at 7 and both held: left alone first, then straight.
  const chord = new InputTimeline(); chord.rebase(0);
  chord.set(l, 1); chord.set(0, 3); chord.set(r, 5); chord.set(l | r, 7);
  assert.deepEqual([1, 2, 3].map(k => steer(chord.tick(TICK_MS * k, 100))), [l, l | r, l | r]);
});

test('both steering ways pressed together and let go together are raced together, never one way alone', () => {
  const both = CONTROL.left | CONTROL.right;
  // A gamepad read once a frame: nothing, both ways, nothing; the frame that read both ways runs no tick.
  const ticks = raceFrames([1, 17.7, 34.4, 51.1, 67.8, 84.5, 101.2], [{ time: 17.7, bits: both }, { time: 34.4, bits: 0 }]);
  assert.deepEqual(ticks.map(tick => tick.bits & both).filter(bits => bits), [both]);
  // The chord made again and held: never one way alone either.
  const again = raceFrames([1, 9, 17, 25, 34, 51, 68], [{ time: 9, bits: both }, { time: 17, bits: 0 }, { time: 25, bits: both }]);
  assert.ok(again.every(tick => [0, both].includes(tick.bits & both)), again.map(tick => tick.bits).join(' '));
});

test('at exactly 30 fps the tick ending at a frame takes the keys held then', () => {
  const frames = Array.from({ length: 12 }, (_, k) => (k + 1) * TICK_MS);
  const ticks = raceFrames(frames, press(25, 100));
  assert.equal(ticks.find(tick => tick.bits & CONTROL.left)?.frame, TICK_MS, 'a press at 25 ms is in the frame at 33.3 ms');
});

test('a late change stamped before a rebase is never a tap, even with later changes waiting', () => {
  // GO at 100 ms; throttle pressed at 110; a countdown tap stamped 90-95 ms is handed over after that.
  const input = new InputTimeline(); input.rebase(0);
  input.rebase(100);
  input.set(CONTROL.throttle, 110); input.set(CONTROL.throttle | CONTROL.left, 90); input.set(CONTROL.throttle, 95);
  assert.equal(input.tick(100 + TICK_MS, 140), CONTROL.throttle);
  // GO at 100; a gamepad flick left at 109-117 ms, then a keyboard tap stamped 90-95 ms handed over late: the flick races.
  const flick = new InputTimeline(); flick.rebase(100);
  assert.equal(flick.tick(100 + TICK_MS, 101), 0);
  flick.set(CONTROL.left, 109); flick.set(0, 117); flick.set(CONTROL.left, 90); flick.set(0, 95);
  assert.deepEqual([2, 3].map(k => flick.tick(100 + TICK_MS * k, 200)), [CONTROL.left, 0]);
  // A press stamped exactly at the rebase is the race's: on the manual clock, a tap right after the resuming frame.
  const resumed = new InputTimeline(); resumed.rebase(1000);
  resumed.set(CONTROL.left, 1000); resumed.set(0, 1010);
  assert.equal(resumed.tick(1030 + TICK_MS, 1040), CONTROL.left);
});

test('a late change from before a rebase never makes a flick after it look made against a key long let go', () => {
  const l = CONTROL.left, r = CONTROL.right;
  // GO at 100 ms, keyboard left held from the countdown and let go at 95; that keyup is handed over after the gamepad
  // flicked right at 109-117 ms. Frames at 101, 134 and 168: left, then the flick, then nothing.
  const late = new InputTimeline(); late.rebase(0); late.set(l, 50); late.rebase(100);
  assert.equal(late.tick(100 + TICK_MS, 101), l);
  late.set(l | r, 109); late.set(l, 117); late.set(0, 95);
  assert.deepEqual([2, 3].map(k => late.tick(100 + TICK_MS * k, [134, 168][k - 2]!)), [r, 0]);
  // Keyboard left pressed at 95 in the countdown, handed over after two right flicks: left was held all along, so each
  // flick is raced with it (straight) and left steers on.
  const held = new InputTimeline(); held.rebase(100);
  assert.equal(held.tick(100 + TICK_MS, 101), 0);
  held.set(r, 105); held.set(0, 110); held.set(r, 115); held.set(0, 120); held.set(l, 95);
  assert.deepEqual([2, 3, 4].map(k => held.tick(100 + TICK_MS * k, 200)), [l | r, l | r, l]);
  // A gamepad flick left at 109-117 ms while keyboard left, pressed at 90 and let go at 95, is handed over around it:
  // the flick is raced.
  const pad = new InputTimeline(); pad.rebase(100);
  assert.equal(pad.tick(100 + TICK_MS, 101), 0);
  pad.set(l, 109); pad.set(l, 90); pad.set(l, 117); pad.set(0, 95);
  assert.deepEqual([2, 3].map(k => pad.tick(100 + TICK_MS * k, 200)), [l, 0]);
});

test('a countdown tap handed over behind a gamepad read is not raced after GO', () => {
  // The last countdown frame (time 100 ms) reads the gamepad's throttle in its callback at 108; a keyboard left tap made
  // at 101-104 ms is handed over after that and waits behind it. GO falls at 105: the tap was made before GO.
  const input = new InputTimeline(); input.rebase(66.7);
  input.set(CONTROL.throttle, 108); input.rebase(100);
  input.set(CONTROL.throttle | CONTROL.left, 101); input.set(CONTROL.throttle, 104);
  input.rebase(105);
  assert.equal(input.tick(105 + TICK_MS, 133.3, 135), CONTROL.throttle);
  // Left pressed in the countdown the same way and still held after GO is held from GO.
  const held = new InputTimeline(); held.rebase(66.7);
  held.set(CONTROL.throttle, 108); held.rebase(100);
  held.set(CONTROL.throttle | CONTROL.left, 101);
  held.rebase(105);
  assert.equal(held.tick(105 + TICK_MS, 133.3, 135), CONTROL.throttle | CONTROL.left);
});

test('a press across GO whose keydown is handed over late is raced as if on time', () => {
  // GO at 100 ms and a first tick taken at 101; left held 95-140 ms, both events handed over after that tick: on time
  // the first tick would have raced it, so it is owed one tick.
  const late = new InputTimeline(); late.rebase(0); late.rebase(100);
  assert.equal(late.tick(100 + TICK_MS, 101), 0);
  late.set(CONTROL.left, 95); late.set(0, 140);
  assert.deepEqual([2, 3, 4].map(k => late.tick(100 + TICK_MS * k, 200) & CONTROL.left), [CONTROL.left, 0, 0]);
  // Let go at 100.5, before the first tick took the keys: on time no tick raced it, and handed over late neither.
  const short = new InputTimeline(); short.rebase(0); short.rebase(100);
  assert.equal(short.tick(100 + TICK_MS, 101), 0);
  short.set(CONTROL.left, 95); short.set(0, 100.5);
  assert.deepEqual([2, 3].map(k => short.tick(100 + TICK_MS * k, 200)), [0, 0]);
  // Wholly before GO (90-98 ms), handed over late: never raced.
  const before = new InputTimeline(); before.rebase(0); before.rebase(100);
  assert.equal(before.tick(100 + TICK_MS, 101), 0);
  before.set(CONTROL.left, 90); before.set(0, 98);
  assert.deepEqual([2, 3].map(k => before.tick(100 + TICK_MS * k, 200)), [0, 0]);
  // The same across a resume: a press from before it, let go after the first tick since, is raced once.
  const resumed = new InputTimeline(); resumed.rebase(0); resumed.rebase(1000);
  assert.equal(resumed.tick(1000 + TICK_MS, 1001), 0);
  resumed.set(CONTROL.right, 990); resumed.set(0, 1050);
  assert.deepEqual([2, 3].map(k => resumed.tick(1000 + TICK_MS * k, 1100)), [CONTROL.right, 0]);
});

test('the tick holding the frame time takes the keys when the callback runs, never after its end', () => {
  // 30 fps from GO at 0, callbacks 1 ms late: a tap at 25-28 ms is raced by the tick ending at the frame at 33.3 ms,
  // so a pause straight after cannot lose it.
  const tap = new InputTimeline(); tap.rebase(0);
  tap.set(CONTROL.left, 25); tap.set(0, 28);
  assert.equal(tap.tick(TICK_MS, TICK_MS, TICK_MS + 1), CONTROL.left);
  // A press after the tick's end, read by a callback running after it (a gamepad read at 35 ms in a frame stamped
  // 30 ms), belongs to the next tick.
  const pad = new InputTimeline(); pad.rebase(0);
  assert.equal(pad.tick(TICK_MS - 30, 1, 2), 0);
  pad.set(CONTROL.left, 35);
  assert.equal(pad.tick(TICK_MS, 30, 35), 0);
  assert.equal(pad.tick(TICK_MS * 2, 60, 61), CONTROL.left);
});

test('after a rebase at the frame that resumes a race, taps made from then on are raced', () => {
  // The race stood 30 ms ahead of the clock when it was paused; the resuming frame at 1000 ms rebases at the clock
  // (not at the race's own time, 1030 ms), so a tap at 1005-1015 ms reaches the first tick after it.
  const input = new InputTimeline(); input.rebase(500);
  input.rebase(1000);
  input.set(CONTROL.left, 1005); input.set(0, 1015);
  assert.equal(input.tick(1030 + TICK_MS, 1033), CONTROL.left);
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

test('random key play at random frame rates: every press raced, nothing raced before its press or for long after its release', () => {
  let seed = 12345;
  const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  const keys = [CONTROL.left, CONTROL.right, CONTROL.throttle];
  for (let run = 0; run < 300; run++) {
    // Frames: a random rate from 120 to 8 fps with jitter, and now and then a hitch (some longer than the race catches up).
    const period = 1000 / (8 + rnd() * 112), frames: number[] = [];
    for (let t = rnd() * period; t < 3000;) { frames.push(t); t += rnd() < 0.03 ? 100 + rnd() * 400 : period * (0.6 + rnd() * 0.8); }
    // Presses: random keys, 2-300 ms long, often overlapping other keys or close together.
    const kept: { bit: number; down: number; up: number }[] = [], free = new Map<number, number>();
    for (let t = 100 + rnd() * 50; t < 2200; t += 5 + rnd() * 120) {
      const bit = keys[Math.floor(rnd() * keys.length)]!;
      if ((free.get(bit) ?? 0) > t) continue;
      const up = t + 2 + rnd() * rnd() * 300;
      kept.push({ bit, down: t, up }); free.set(bit, up + 1);
    }
    const events = kept.flatMap(p => [{ time: p.down, bit: p.bit, down: true }, { time: p.up, bit: p.bit, down: false }]).sort((x, y) => x.time - y.time);
    let bits = 0;
    const changes = events.map(event => ({ time: event.time, bits: bits = event.down ? bits | event.bit : bits & ~event.bit }));
    // Each frame's callback runs up to 15 ms after its time (never after the next frame's), with the events handed over by then.
    const lags = frames.map((clock, i) => rnd() * Math.min(15, ((frames[i + 1] ?? clock + period) - clock) * 0.9));
    const ticks = raceFrames(frames, changes, i => lags[i]!);
    const last = Math.max(...kept.map(p => p.up));
    for (const bit of keys) {
      const mine = kept.filter(p => p.bit === bit);
      const raced = ticks.filter(t => t.bits & bit);
      // Every press is raced, at least one tick each; but a tap one way made wholly while the other way was held may
      // be dropped (it is raced only together with that key).
      const opposite = bit & (CONTROL.left | CONTROL.right) ? (CONTROL.left | CONTROL.right) & ~bit : 0;
      const free = mine.filter(p => !kept.some(q => q.bit === opposite && q.down <= p.down && q.up >= p.up));
      assert.ok(raced.length >= free.length, `run ${run}: ${free.length} presses of ${bit}, ${raced.length} ticks`);
      if (!mine.length) { assert.equal(raced.length, 0); continue; }
      // Nothing before the first press is raced: not by a callback that ran before it, nor in a tick that ended before it.
      assert.ok(raced.every(t => t.seen >= mine[0]!.down && t.end >= mine[0]!.down), `run ${run}: ${bit} raced before its first press`);
      // Within the presses' own lengths, give or take a tick each, and a few taps that had to wait their turn.
      const bound = mine.reduce((sum, p) => sum + Math.max(1, Math.ceil((p.up - p.down) / TICK_MS) + 1), 0);
      assert.ok(raced.length <= bound, `run ${run}: ${bit}: ${raced.length} ticks for presses worth at most ${bound}`);
    }
    // Ticks wholly after the last release race only the taps still owed, a few at most, and then the race is straight.
    const after = ticks.filter(t => t.end - TICK_MS > last);
    let busy = after.length; while (busy > 0 && !after[busy - 1]!.bits) busy--;
    const recent = kept.filter(p => p.up > last - 600).length;
    assert.ok(busy <= 2 + recent, `run ${run}: keys raced ${busy} ticks after the last release`);
  }
});

test('keyboard and gamepad together, keys handed over late across GO and a pause: no key stuck, none made up, gamepad turns raced', () => {
  // A model of main.ts's loop: keyboard events (some handed over up to 120 ms late, in order) and a gamepad read once a
  // frame feed one set of bits; the race stands still before GO and during a pause, rebasing each frame, and the frame
  // that crosses GO rebases at GO. With `sparse`, the keyboard steers only around GO (late countdown keys against
  // gamepad turns after it).
  let seed = 4321;
  const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  const L = CONTROL.left, R = CONTROL.right, TH = CONTROL.throttle, KEYS = [L, R, TH];
  let checked = 0;
  for (const sparse of [false, true]) for (let run = 0; run < 200; run++) {
    const period = 1000 / (10 + rnd() * 50), go = 200 + rnd() * 100;
    const kb: { time: number; bit: number; down: boolean; at: number }[] = [];
    for (const bit of KEYS) for (let t = rnd() * 300; t < (sparse && bit !== TH ? go + 20 : 1400); t += 20 + rnd() * 200) {
      const up = t + 5 + rnd() * 150, lag = () => rnd() < 0.15 ? rnd() * 120 : rnd() * 5;
      kb.push({ time: t, bit, down: true, at: t + lag() }, { time: up, bit, down: false, at: up + lag() });
      t = up;
    }
    kb.sort((a, b) => a.time - b.time);
    for (let i = 1; i < kb.length; i++) kb[i]!.at = Math.max(kb[i]!.at, kb[i - 1]!.at);
    const pad: { time: number; bits: number }[] = [{ time: 0, bits: 0 }];
    for (let t = rnd() * 200; t < 1400; t += 10 + rnd() * 120) pad.push({ time: t, bits: rnd() < 0.4 ? 0 : KEYS[Math.floor(rnd() * 3)]! | (rnd() < 0.2 ? KEYS[Math.floor(rnd() * 3)]! : 0) });
    const padAt = (t: number) => pad.reduce((bits, p) => p.time <= t ? p.bits : bits, 0);
    const keysAt = (t: number) => kb.reduce((bits, e) => e.time > t ? bits : e.down ? bits | e.bit : bits & ~e.bit, 0);
    const pauseAt = go + 300 + rnd() * 400, resumeAt = pauseAt + (rnd() < 0.5 ? 0 : 50 + rnd() * 300);
    const input = new InputTimeline(); input.rebase(0);
    let keys = 0, padBits = 0, next = 0, accumulated = 0, last = 0;
    const ticks: { bits: number; end: number; frame: number }[] = [], reads: { at: number; pad: number; keys: number }[] = [];
    for (let clock = period; clock < 2200; clock += period * (0.7 + rnd() * 0.6)) {
      const sampled = clock + rnd() * Math.min(8, period / 2);
      while (next < kb.length && kb[next]!.at <= sampled) { const e = kb[next++]!; keys = e.down ? keys | e.bit : keys & ~e.bit; input.set(keys | padBits, e.time); }
      padBits = padAt(sampled); input.set(keys | padBits, sampled);
      reads.push({ at: sampled, pad: padBits, keys });
      const dt = (clock - last) / 1000; last = clock;
      if (clock < go || clock >= pauseAt && clock < resumeAt) { input.rebase(Math.min(clock, clock - accumulated * 1000)); continue; }
      let raced = Math.min(MAX_FRAME_SECONDS, dt);
      if (clock - dt * 1000 < go) { raced = (clock - go) / 1000; input.rebase(go); }
      accumulated += raced;
      while (tickDue(accumulated)) { accumulated -= TICK_SECONDS; const end = clock - accumulated * 1000; ticks.push({ bits: input.tick(end, clock, sampled), end, frame: sampled }); }
    }
    // Once every event is in, the race takes exactly the keys held.
    assert.equal(ticks.at(-1)!.bits, keysAt(Infinity) | padAt(Infinity), `run ${run}: a key stuck or missing at the end`);
    // No key is raced that no control held after GO, or that the page did not believe held.
    for (const bit of KEYS) if (ticks.some(t => t.bits & bit)) {
      let ever = reads.some(r => (r.pad | r.keys) & bit);
      for (let t = go; t < 2200 && !ever; t += 0.5) if ((keysAt(t) | padAt(t)) & bit) ever = true;
      assert.ok(ever, `run ${run}: ${bit} raced but never held after GO`);
    }
    // A gamepad turn read one way alone (no keyboard steering near it), after GO and with a tick raced after the read
    // before the pause, is raced.
    for (let i = 1; i < reads.length - 1; i++) {
      const read = reads[i]!, steer = read.pad & (L | R);
      if (steer !== L && steer !== R || read.at < go + 40 || !ticks.some(t => t.frame > read.at && t.frame < pauseAt)) continue;
      let alone = [i - 1, i, i + 1].every(k => !(reads[k]!.keys & (L | R)));
      for (let t = reads[i - 1]!.at - 150; t <= reads[i + 1]!.at && alone; t += 0.5) if (keysAt(t) & (L | R)) alone = false;
      if (!alone) continue;
      assert.ok(ticks.some(t => t.bits & steer && t.end >= read.at - 2 * TICK_MS && t.end <= read.at + 300), `run ${run}: gamepad ${steer} read at ${read.at.toFixed(1)} not raced`);
      checked++;
    }
  }
  assert.ok(checked > 300, `${checked} gamepad turns checked`);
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

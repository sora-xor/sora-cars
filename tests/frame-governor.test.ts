import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createFrameGovernor, GOVERNOR_TUNING, governWindow, initialGovernorState, type GovernorState, type GovernorStep,
} from '../src/game/three/frame-governor.ts';

const BUDGET = 1000 / 60;

/** One judged window per second; `meanOf` gives the mean interval at the current level (the frames respond to it). */
function simulate(state: GovernorState, meanOf: (level: number, second: number) => number, seconds: number, levels: number, start = 0) {
  const seen: number[] = [], reasons: string[] = [];
  for (let i = 0; i < seconds; i++) {
    const mean = meanOf(state.level, i);
    state = governWindow(state, { at: start + (i + 1) * 1000, frames: Math.max(10, Math.round(1000 / mean)), mean }, levels);
    seen.push(state.level); reasons.push(state.reason);
  }
  return { state, levels: seen, reasons };
}
const byLevel = (means: readonly number[]) => (level: number) => means[Math.min(level, means.length - 1)]!;

test('with headroom the governor never leaves full quality', () => {
  const { levels } = simulate(initialGovernorState(), () => BUDGET, 120, 2);
  assert.ok(levels.every(level => level === 0));
});

test('one slow window or an isolated hitch does not step down', () => {
  const means = [BUDGET, 30, BUDGET, BUDGET, 25, BUDGET, BUDGET];
  const { levels } = simulate(initialGovernorState(), (_, i) => means[i]!, means.length, 2);
  assert.ok(levels.every(level => level === 0));
});

test('steps down while each step helps, holding between steps, and settles', () => {
  const { levels, reasons } = simulate(initialGovernorState(), byLevel([25, 21, 16.7]), 8, 2);
  // Down at the second slow window; the step is judged over two windows; the next step waits for holdMs (3 s).
  assert.deepEqual(levels, [0, 1, 1, 1, 2, 2, 2, 2]);
  assert.ok(reasons.includes('step helped'));
});

test('when no step helps (a 50 Hz display) the picture goes back and the cadence is learned', () => {
  const { state, levels, reasons } = simulate(initialGovernorState(), () => 20, 300, 2);
  // Each step is judged over two windows; a failed one takes the next once holdMs (3 s) has passed since the last change.
  assert.deepEqual(levels.slice(0, 8), [0, 1, 1, 1, 2, 2, 2, 0]);
  // The steps are tried again only when the change budget has room for the whole way down and back: once the three
  // changes of this probe have left the five-minute window.
  assert.equal(levels.filter(level => level > 0).length, 6, 'six seconds of the reduced picture in five minutes');
  assert.ok(reasons.includes('steps did not help'));
  assert.equal(state.level, 0);
  assert.equal(state.capMs, 20);
  const later = simulate(state, () => 20, 120, 2, 300000);
  assert.equal(later.levels.filter(level => level > 0).length, 6, 'tried again after five minutes, as briefly');
  // One window back at 60 is not enough to drop the learned cadence; two in a row are.
  let after = simulate(state, () => BUDGET, 1, 2, 300000);
  assert.equal(after.state.capMs, 20);
  after = simulate(after.state, () => BUDGET, 1, 2, 301000);
  assert.equal(after.state.capMs, 0);
});

test('a learned cadence survives single quick windows: no cycle of steps down and back', () => {
  const { state } = simulate(initialGovernorState(), () => 20, 8, 2);
  assert.equal(state.capMs, 20);
  const means = [20, 20, BUDGET, 20, 20, 20, BUDGET, 20, 20, 20];
  // Until the retry wait (30 s after the failed steps at 6 s) is over.
  const later = simulate(state, (_, i) => means[i % means.length]!, 27, 2, 8000);
  assert.ok(later.levels.every(level => level === 0));
  assert.equal(later.state.capMs, 20);
});

test('jitter around the threshold cannot strand a useless step (18.5, 18.5, 18.3, then 18.5 for ever)', () => {
  const means = [18.5, 18.5, 18.3];
  const { state, levels } = simulate(initialGovernorState(), (_, i) => means[i] ?? 18.5, 120, 2);
  assert.equal(state.level, 0);
  assert.equal(levels.filter(level => level > 0).length, 6, 'one probe of six seconds, not retried while the budget has no room');
});

test('a step that saves too little to show does not stop the descent: the next one is judged with it', () => {
  // At night MSAA alone may not show in the intervals while GI does: both stay.
  const { state, levels } = simulate(initialGovernorState(), byLevel([22, 21.5, 16.7]), 30, 2);
  assert.deepEqual(levels.slice(0, 6), [0, 1, 1, 1, 2, 2]);
  assert.equal(state.capMs, 0);
  assert.ok(levels.slice(4, 14).every(level => level === 2), 'kept while it is needed');
});

test('a step that helps is kept, and a later one that costs nothing in this light is undone', () => {
  // Level 1 (no MSAA) helps; level 2 (no GI) saves nothing by day.
  const { state, levels, reasons } = simulate(initialGovernorState(), byLevel([22, 19, 19]), 60, 2);
  assert.deepEqual(levels.slice(0, 9), [0, 1, 1, 1, 2, 2, 2, 1, 1]);
  assert.ok(reasons.includes('steps did not help'));
  assert.equal(state.capMs, 19);
  assert.ok(levels.slice(8, 36).every(level => level <= 1), 'no GI step again before the retry wait is over');
  // Frames at the learned cadence look like a step that buys nothing: full quality is tried 10 s after settling and
  // rolled back; the next trial, 20 s later, finds no room left to roll back in the change budget and stands. That
  // costs frames (22 ms against 19), never more than without the governor, until changes leave the five-minute window.
  assert.deepEqual(levels.slice(17, 21), [0, 0, 0, 1]);
  assert.ok(levels.slice(40).every(level => level === 0));
  assert.equal(reasons.at(-1), 'trial kept: no room to roll back');
});

test('one spoilt probation window does not rule out 60 fps for good', () => {
  // Levels 0 and 1 run at 30 fps, level 2 at 60, but a passing load spoils the first window of its probation.
  const { state, levels } = simulate(initialGovernorState(), (level, i) => (level < 2 || i === 5 ? 1000 / 30 : BUDGET), 330, 2);
  assert.deepEqual(levels.slice(0, 8), [0, 1, 1, 1, 2, 2, 2, 0]);
  // The cost of the change budget: the probe is tried again only once its three changes have left the five-minute
  // window (the rules before: after 30 s).
  assert.ok(levels.slice(8, 300).every(level => level === 0));
  assert.equal(levels.at(-1), 2, 'tried again after the wait, and kept');
  assert.equal(state.capMs, 0);
});

test('frames paced by something else, over and under budget in turn, neither cycle nor strand a reduced picture', () => {
  // Six seconds at 50 fps, two at 60, whatever the level, in four phases against the windows (Codex review 4: with a
  // 500 ms shift two quick windows credited GI, which then stayed off for the rest of the race).
  for (const shift of [0, 500, 1500, 3000]) {
    const steps = [0, 1].map((i): GovernorStep => ({ id: `s${i}`, change: `s${i}`, apply() {} }));
    const governor = createFrameGovernor(steps);
    let reduced = 0;
    for (let now = 0; now < 300000;) {
      const interval = (now + shift) % 8000 < 6000 ? 20 : BUDGET;
      if (governor.level > 0) reduced += interval;
      governor.frame(now += interval);
    }
    assert.ok(governor.state().changes <= 16, `shift ${shift}: ${governor.state().changes} changes in five minutes`);
    assert.ok(reduced <= 60000, `shift ${shift}: ${(reduced / 1000).toFixed(1)} reduced seconds in five minutes`);
    assert.equal(governor.level, 0, `shift ${shift}: full quality at the end`);
  }
});

test('at the lowest level, frames as slow as before the descent try the full picture against them', () => {
  // Level 2 was credited, then something else paces every level at 20 ms: back to full quality a level at a time.
  let state: GovernorState = { ...initialGovernorState(), level: 2, changedAt: 0, before: [NaN, 20, 20] };
  const { state: after, levels, reasons } = simulate(state, () => 20, 60, 2, 0);
  assert.equal(reasons[2], 'the step buys nothing now');
  assert.deepEqual(levels.slice(0, 10), [2, 2, 1, 1, 1, 1, 0, 0, 0, 0]);
  assert.ok(reasons.includes('trial kept'));
  // At full quality the same frames are slow with nothing learned yet: one probe of the steps learns the cadence.
  assert.ok(reasons.includes('steps did not help'));
  assert.equal(after.level, 0);
  assert.equal(after.capMs, 20, 'the cadence is learned');
  assert.ok(levels.slice(17).every(level => level === 0), 'and the full picture stays');
  assert.ok(after.changes.length <= GOVERNOR_TUNING.maxChanges);
  // The scene got heavier (the descent began at 33 ms; now 45, 38 and 33): the lowest level still buys the most, so
  // the trial rolls back, and the frames it measured above are what the step is judged against from then on.
  state = { ...initialGovernorState(), level: 2, changedAt: 0, before: [NaN, 33, 33] };
  const bound = simulate(state, byLevel([45, 38, 33]), 300, 2, 0);
  assert.ok(bound.levels.filter(level => level === 2).length >= 270, 'the lowest level holds most of the time');
  assert.equal(bound.state.level, 2);
});

test('very slow frames cannot outlast a trial: two slow windows roll it back however long they are', () => {
  const { governor, run } = harness(level => (level === 0 ? 150 : 18), 1);
  const reasons: string[] = [];
  let atFull = 0;
  for (let second = 0; second < 180; second++) {
    run(1000);
    if (governor.level === 0) atFull++;
    reasons.push(governor.state().reason);
  }
  assert.ok(reasons.includes('trial rolled back'));
  assert.ok(!reasons.includes('trial kept'));
  assert.ok(atFull <= 20, `${atFull} s at 7 fps in three minutes`);
});

test('steps up only after sustained time without a slow window, and rolls a failed trial back with a longer wait', () => {
  const start = { ...initialGovernorState(), level: 1, changedAt: 0 };
  let result = simulate(start, byLevel([22, BUDGET]), 9, 1);
  assert.ok(result.levels.every(level => level === 1), 'no trial before upAfterMs without a slow window');
  result = simulate(result.state, byLevel([22, BUDGET]), 1, 1, 9000);
  assert.equal(result.state.level, 0, 'trial after ten seconds');
  assert.ok(result.state.trial);
  result = simulate(result.state, byLevel([22, BUDGET]), 2, 1, 10000);
  assert.equal(result.state.level, 0, 'two slow windows, but holdMs (3 s) since the trial began');
  result = simulate(result.state, byLevel([22, BUDGET]), 1, 1, 12000);
  assert.equal(result.state.level, 1, 'the slow windows roll the trial back');
  assert.equal(result.state.reason, 'trial rolled back');
  assert.equal(result.state.backoff, GOVERNOR_TUNING.backoffMs * 2);
  result = simulate(result.state, byLevel([22, BUDGET]), 19, 1, 13000);
  assert.ok(result.levels.every(level => level === 1), 'the doubled wait holds the level');
  result = simulate(result.state, byLevel([22, BUDGET]), 1, 1, 32000);
  assert.equal(result.state.level, 0, 'the next trial comes after the doubled wait');
});

test('a trial is judged on consecutive slow windows within its time only', () => {
  const trial: GovernorState = { ...initialGovernorState(), level: 0, changedAt: 0, changes: [0], trial: { from: 1, at: 0, slow: 0, windows: 0 } };
  // Slow, good, slow inside the trial: not two in a row, so it stands.
  let result = simulate(trial, (_, i) => [22, BUDGET, 22][i]!, 3, 1);
  assert.equal(result.state.level, 0);
  assert.equal(result.state.reason, 'trial kept');
  // Slow windows after the trial's time are an ordinary descent: no rollback, no doubled wait.
  result = simulate(trial, (_, i) => [BUDGET, BUDGET, BUDGET][i] ?? 22, 5, 1);
  assert.deepEqual(result.levels, [0, 0, 0, 0, 1]);
  assert.equal(result.state.reason, 'slow');
  assert.equal(result.state.backoff, GOVERNOR_TUNING.backoffMs);
});

/** A governor over recording steps, fed drawn frames whose interval depends on its level. */
function harness(intervalAt: (level: number) => number, levels = 2) {
  const calls: string[] = [];
  const steps = Array.from({ length: levels }, (_, i): GovernorStep =>
    ({ id: `s${i}`, change: `s${i}`, apply: reduced => { calls.push(`s${i}:${reduced ? 'on' : 'off'}`); } }));
  const governor = createFrameGovernor(steps);
  let now = 0;
  const run = (ms: number) => { const end = now + ms; while (now < end) governor.frame(now += intervalAt(governor.level)); };
  return { governor, calls, run, pause: (ms: number) => { now += ms; } };
}

test('very slow frames are still judged: a window waits for its ten intervals', () => {
  const { governor, run } = harness(level => (level === 0 ? 120 : 16.7), 1);
  run(4000);
  assert.equal(governor.level, 1);
});

test('pauses are cut out: time before a pause does not count toward a trial', () => {
  const { governor, run, pause } = harness(level => (level === 0 ? 25 : 16.7), 1);
  run(5000);
  assert.equal(governor.level, 1);
  run(7000);
  assert.equal(governor.state().changes, 1, 'nine good seconds: no trial yet');
  pause(60000);
  run(4000);
  assert.equal(governor.state().changes, 1, 'nine good seconds before a minute away and four after are not ten in a row');
  run(8000);
  assert.equal(governor.state().changes, 2, 'a trial follows ten good seconds of active time');
  assert.equal(governor.level, 0);
});

test('switching off or forcing restores every step, and bad levels are ignored', () => {
  const { governor, calls } = harness(() => 16.7);
  governor.force(2);
  assert.deepEqual(calls, ['s0:on', 's1:on']);
  governor.force(Number.NaN);
  assert.equal(governor.level, 2, 'a non-finite level is ignored');
  governor.setEnabled(false);
  assert.equal(governor.level, 0, 'off restores full quality even from a forced level');
  assert.deepEqual(calls, ['s0:on', 's1:on', 's1:off', 's0:off']);
  assert.equal(governor.state().forced, null);
  governor.setEnabled(false);
  governor.setEnabled(true);
  governor.setEnabled(true);
  assert.equal(calls.length, 4, 'repeated calls change nothing');
});

test('a step is credited only when both windows beat the frames that caused it', () => {
  // A passing load: two slow windows, then one quick window as it ends, then the frames are as slow as before.
  const means = [22, 22, BUDGET, 21.5];
  const { levels, reasons } = simulate(initialGovernorState(), (_, i) => means[i] ?? 21.5, 5, 2);
  assert.deepEqual(levels, [0, 1, 1, 1, 2]);
  assert.equal(reasons[3], 'slow', 'not credited; the next step waits for holdMs');
  assert.equal(reasons.at(-1), 'trying the next step');
});

test('frames held just over budget by something else do not keep a step: the level above is tried and kept', () => {
  // Level 1 was credited while a load passed; now every level runs at 17.8 ms (neither good nor slow).
  const start = { ...initialGovernorState(), level: 1, changedAt: 0 };
  const { state, levels } = simulate(start, () => 17.8, 20, 1);
  assert.equal(state.level, 0);
  assert.equal(levels.filter(level => level === 1).length, 9, 'tried after ten seconds without a slow window');
  assert.equal(state.trial, null);
  assert.equal(state.reason, 'trial kept');
});

test('a level cannot be forced while off, and switching on again keeps a forced level', () => {
  const { governor, calls } = harness(() => 16.7);
  governor.setEnabled(false);
  governor.force(2);
  assert.equal(governor.level, 0);
  assert.deepEqual(calls, []);
  governor.setEnabled(true);
  governor.force(1);
  governor.setEnabled(true);
  assert.equal(governor.level, 1);
  assert.equal(governor.state().forced, 1);
  governor.restart();
  assert.equal(governor.level, 1, 'a restart keeps a forced level');
  governor.force(null);
  assert.equal(governor.level, 0);
});

test('a restart (a new course) begins at full quality', () => {
  const { governor, run } = harness(level => (level === 0 ? 25 : 16.7));
  run(5000);
  assert.equal(governor.level, 1);
  governor.restart();
  assert.equal(governor.level, 0);
});

test('a step easing between its looks is judged on its own frames, not on the fade', () => {
  // The step's frames are slow while it fades (its passes still run) and quick once it has settled.
  let settlingUntil = -Infinity, now = 0;
  const instants: boolean[] = [];
  const step: GovernorStep = {
    id: 'fade', change: 'fade',
    apply: (_reduced, instant = false) => { instants.push(instant); if (!instant) settlingUntil = now + 2000; },
    settling: () => now < settlingUntil,
  };
  const governor = createFrameGovernor([step]);
  const interval = () => (governor.level === 0 || now < settlingUntil ? 25 : BUDGET);
  const run = (ms: number) => { const end = now + ms; while (now < end) governor.frame(now += interval()); };
  run(2600);
  assert.equal(governor.level, 1, 'two slow windows step down');
  run(1900);
  assert.equal(governor.level, 1, 'slow frames during a two-second fade are not judged: the step is not given up');
  run(3000);
  assert.equal(governor.level, 1);
  assert.equal(governor.state().reason, 'step helped', 'judged on the frames after the fade');
  governor.setEnabled(false);
  assert.deepEqual(instants, [false, true], 'a governed step eases; switching off restores at once');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createFrameGovernor, GOVERNOR_TUNING, governWindow, initialGovernorState, type GovernorState, type GovernorStep,
} from '../src/game/three/frame-governor.ts';

const BUDGET = 1000 / 60;
/** Feed one judged window per second with the given mean interval. */
function run(state: GovernorState, means: readonly number[], levels: number, start = 0): { state: GovernorState; levels: number[] } {
  const seen: number[] = [];
  means.forEach((mean, i) => {
    state = governWindow(state, { at: start + (i + 1) * 1000, frames: Math.round(1000 / mean), mean }, levels);
    seen.push(state.level);
  });
  return { state, levels: seen };
}

test('with headroom the governor never leaves full quality', () => {
  const { levels } = run(initialGovernorState(), Array(120).fill(BUDGET), 3);
  assert.ok(levels.every(level => level === 0));
});

test('one slow window or an isolated hitch does not step down', () => {
  const means = [BUDGET, 30, BUDGET, BUDGET, 25, BUDGET, BUDGET];
  const { levels } = run(initialGovernorState(), means, 3);
  assert.ok(levels.every(level => level === 0));
});

test('two slow windows step down one level, then hold before the next', () => {
  const { levels } = run(initialGovernorState(), [25, 25, 25, 25, 25, 25], 3);
  // Down at the second window, then held for holdMs (3 s) before the next step.
  assert.deepEqual(levels, [0, 1, 1, 1, 2, 2]);
});

test('steps up only after sustained good windows, and rolls a failed trial back with a longer wait', () => {
  let state = { ...initialGovernorState(), level: 1, changedAt: 0 };
  let result = run(state, Array(9).fill(BUDGET), 2);
  assert.ok(result.levels.every(level => level === 1), 'no trial before upAfterMs of good frames');
  result = run(result.state, [BUDGET], 2, 9000);
  assert.equal(result.state.level, 0, 'trial after ten good seconds');
  assert.ok(result.state.trial);
  // The trial is too slow: back to level 1, and the next trial waits twice as long.
  result = run(result.state, [22, 22], 2, 10000);
  assert.equal(result.state.level, 1);
  assert.equal(result.state.trial, null);
  assert.equal(result.state.backoff, GOVERNOR_TUNING.backoffMs * 2);
  state = result.state;
  result = run(state, Array(15).fill(BUDGET), 2, 12000);
  assert.ok(result.levels.every(level => level === 1), 'the doubled wait holds the level');
  result = run(result.state, Array(10).fill(BUDGET), 2, 27000);
  assert.equal(result.state.level, 0);
});

test('a kept trial stays up', () => {
  const state = { ...initialGovernorState(), level: 1, changedAt: 0 };
  const { levels } = run(state, Array(30).fill(BUDGET), 1);
  assert.equal(levels.at(-1), 0);
  assert.equal(levels.filter((level, i) => i > 0 && level !== levels[i - 1]).length, 1, 'one change only');
});

test('a cadence the levels cannot change (a 50 Hz display) returns to full quality and is learned', () => {
  // Every level leaves the frames at 20 ms: after the descent it goes back to level 0 and stays there.
  const { state, levels } = run(initialGovernorState(), Array(60).fill(20), 2);
  assert.equal(state.level, 0);
  assert.ok(state.capMs >= 19.9 && state.capMs <= 20.1);
  const last = levels.lastIndexOf(2);
  assert.ok(last > 0 && last < 15, 'the descent is short');
  assert.ok(levels.slice(last + 1).every(level => level === 0), 'no further descent at the learned cadence');
  // When frames come back to 60, the learned cadence is dropped.
  const after = run(state, [BUDGET], 2, 60000);
  assert.equal(after.state.capMs, 0);
});

test('a descent that helps is kept', () => {
  const means = [25, 25, 17, 17.5, 17, 16.7, 16.7, 16.7, 16.7];
  const { levels, state } = run(initialGovernorState(), means, 3);
  assert.equal(state.level, 1);
  assert.equal(state.capMs, 0);
  assert.equal(state.descentFrom, null);
  assert.ok(levels.every(level => level <= 1));
});

test('the governor applies cumulative steps, restores them in reverse and ignores pauses', () => {
  const calls: string[] = [];
  const step = (id: string): GovernorStep => ({ id, change: id, apply: reduced => { calls.push(`${id}:${reduced ? 'on' : 'off'}`); } });
  const governor = createFrameGovernor([step('a'), step('b')]);
  let now = 0;
  const frames = (count: number, interval: number) => { for (let i = 0; i < count; i++) governor.frame(now += interval); };
  frames(200, 33.4);
  assert.equal(governor.level, 2);
  assert.deepEqual(calls, ['a:on', 'b:on']);
  // A pause (a menu, a course load) is not a slow frame.
  now += 5000; frames(1, 16.7);
  assert.equal(governor.level, 2);
  governor.force(0);
  assert.deepEqual(calls, ['a:on', 'b:on', 'b:off', 'a:off']);
  governor.force(null);
  governor.setEnabled(false);
  frames(400, 40);
  assert.equal(governor.level, 0, 'off means full quality');
  assert.equal(governor.state().enabled, false);
});

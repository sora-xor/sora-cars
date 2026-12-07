import test from 'node:test';
import assert from 'node:assert/strict';
import { TICK_SECONDS, drawDue, nextDrawTime, tickBlend } from '../src/game/race-clock';

/** Frame times as a browser reports them (rounded to 0.1 ms) for a display at `hz`; how many of `frames` draw. */
function drawn(hz: number, frames: number): number {
  let last = 0, draws = 0;
  for (let i = 1; i <= frames; i++) {
    const time = Math.round(i * 10000 / hz) / 10;
    if (drawDue(time, last)) { draws++; const next = nextDrawTime(time, last); assert.ok(next <= time, 'the draw clock is never ahead of the frame'); last = next; }
  }
  return draws;
}

test('a display at about 60 Hz draws every frame; faster ones draw about 60 a second', () => {
  for (const hz of [59.94, 60, 60.03, 61]) assert.equal(drawn(hz, 600), 600, `${hz} Hz: every frame drawn`);
  assert.equal(drawn(120, 1200), 600, '120 Hz: every other frame');
  const fast = drawn(144, 1440);
  assert.ok(fast >= 600 && fast <= 630, `144 Hz: ${fast} draws in 10 s`);
});

test('the picture is drawn at the present between the two newest ticks', () => {
  assert.equal(tickBlend(0), 1);
  assert.ok(Math.abs(tickBlend(-TICK_SECONDS / 4) - 0.75) < 1e-12);
  assert.equal(tickBlend(-TICK_SECONDS * 2), 0);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { setFrameGovernorEnabled } from '../src/game/three/frame-governor.ts';
import { createRaceGovernor, GOVERNOR_LADDER } from '../src/game/three/race-governor.ts';
import type { PixelArtPass } from '../src/game/three/pixel-art/pass.ts';

// The governor reads ?governor and the saved choice from the page: a minimal page with it on.
Object.assign(globalThis, { window: { location: { search: '?governor=on' }, localStorage: { getItem: () => null, setItem() {} } } });

/** The pass as the race governor sees it: its options, the kept sample counts and the rehearsals. */
function fakePass() {
  const options = { sceneSamples: 4, giBounce: 1 };
  const kept: number[][] = [];
  let grid = { artWidth: 835 };
  const pass = {
    options: () => ({ ...options }),
    configure: (next: Partial<typeof options>) => { Object.assign(options, next); },
    keepSceneSamples: (samples: readonly number[]) => { kept.push([...samples]); },
    rehearse: (draw: () => void) => { draw(); },
    grid: () => grid,
  };
  return { pass: pass as unknown as PixelArtPass, options, kept, resize: () => { grid = { artWidth: 835 }; } };
}

test('the levels are drawn once per picture size and course, and full quality is put back', () => {
  const { pass, options, kept, resize } = fakePass();
  const race = createRaceGovernor(pass);
  const drawn: string[] = [];
  const draw = () => { drawn.push(`${options.sceneSamples}/${options.giBounce}`); };
  race.warm(draw);
  assert.deepEqual(drawn, ['0/1', '0/0'], 'level 1 (no MSAA), then level 2 (no MSAA, no GI)');
  assert.deepEqual(options, { sceneSamples: 4, giBounce: 1 });
  assert.deepEqual(kept.at(-1), [4, 0], 'both scene targets stay');
  race.warm(draw);
  assert.equal(drawn.length, 2, 'warm levels are not drawn again');
  resize();
  race.warm(draw);
  assert.equal(drawn.length, 4, 'a new picture size draws them again');
  race.begin(0, true);
  race.warm(draw);
  assert.equal(drawn.length, 6, 'so does a new course');
});

test('switching on again at the lowest level keeps the full-quality target; off releases the reduced one', () => {
  const { pass, options, kept } = fakePass();
  const race = createRaceGovernor(pass);
  race.force(2);
  assert.deepEqual(options, { sceneSamples: 0, giBounce: 0 });
  race.setEnabled(true);
  assert.deepEqual(kept.at(-1), [4, 0], 'the 4x target is kept while the picture runs without MSAA');
  race.setEnabled(false);
  assert.deepEqual(options, { sceneSamples: 4, giBounce: 1 }, 'off restores full quality from a forced level');
  assert.deepEqual(kept.at(-1), []);
  assert.equal(race.level, 0);
});

test('the saved preference reaches a running governor, which warms its levels when switched back on', () => {
  const { pass, options } = fakePass();
  const race = createRaceGovernor(pass);
  const drawn: number[] = [];
  race.warm(() => { drawn.push(options.sceneSamples); });
  setFrameGovernorEnabled(false);
  assert.equal(race.enabled, false);
  race.warm(() => { drawn.push(options.sceneSamples); });
  assert.equal(drawn.length, 2, 'off: nothing to warm');
  setFrameGovernorEnabled(true);
  assert.equal(race.enabled, true);
  race.warm(() => { drawn.push(options.sceneSamples); });
  assert.equal(drawn.length, 4);
});

test('every step says what it changes', () => {
  const { pass } = fakePass();
  createRaceGovernor(pass);
  const handle = (globalThis as unknown as { window: { __soraFrameGovernor: { ladder: readonly string[]; changes: Record<string, string> } } })
    .window.__soraFrameGovernor;
  assert.deepEqual([...handle.ladder], [...GOVERNOR_LADDER]);
  for (const id of GOVERNOR_LADDER) assert.ok(handle.changes[id]!.length > 80, id);
});

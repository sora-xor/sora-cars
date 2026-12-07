import assert from 'node:assert/strict';
import test from 'node:test';
import type * as THREE from 'three';
import { setFrameGovernorEnabled } from '../src/game/three/frame-governor.ts';
import { createRaceGovernor, GOVERNOR_LADDER } from '../src/game/three/race-governor.ts';
import type { PixelArtPass } from '../src/game/three/pixel-art/pass.ts';

// The governor reads ?governor and the saved choice from the page: a minimal page with it on.
Object.assign(globalThis, { window: { location: { search: '?governor=on' }, localStorage: { getItem: () => null, setItem() {} } } });

const scene = {} as THREE.Scene, camera = {} as THREE.Camera;

/** The pass as the race governor sees it: its options, the kept sample counts and the warm-ups. */
function fakePass() {
  const options = { sceneSamples: 4, giBounce: 1 };
  const kept: number[][] = [];
  const warmed: string[] = [];
  let grid = { artWidth: 835 };
  const pass = {
    options: () => ({ ...options }),
    configure: (next: Partial<typeof options>) => { Object.assign(options, next); },
    keepSceneSamples: (samples: readonly number[]) => { kept.push([...samples]); },
    warmSwitches: () => { warmed.push(`${options.sceneSamples}/${options.giBounce} keeps ${kept.at(-1)?.join(',')}`); },
    grid: () => grid,
  };
  return { pass: pass as unknown as PixelArtPass, options, kept, warmed, resize: () => { grid = { artWidth: 835 }; } };
}

/** Drawn frames for `seconds` through begin, as the world calls it: 25 ms apart at full quality, 60 fps below. */
function frames(race: ReturnType<typeof createRaceGovernor>, course: object, from: number, seconds: number, preparation = 0) {
  let now = from;
  for (const end = from + seconds * 1000; now < end; now += race.level === 0 ? 25 : 1000 / 60) race.begin(now, course, preparation);
  return now;
}

test('the switches are warmed once per picture size and preparation, at the current level, with both targets kept', () => {
  const { pass, options, warmed, resize } = fakePass();
  const race = createRaceGovernor(pass);
  const kanda = {}, hakone = {};
  race.begin(0, kanda, 0);
  race.warm(scene, camera);
  assert.deepEqual(warmed, ['4/1 keeps 4,0'], 'drawn after the full-quality frame; both sample counts kept');
  race.warm(scene, camera);
  assert.equal(warmed.length, 1, 'warm switches are not drawn again');
  resize();
  race.warm(scene, camera);
  assert.equal(warmed.length, 2, 'a new picture size draws them again');
  // Slow frames step the picture down; a preparation (new car bodies) warms again without starting afresh.
  let now = frames(race, kanda, 16, 6);
  assert.equal(race.level, 1);
  race.begin(now, kanda, 1);
  race.warm(scene, camera);
  assert.equal(race.level, 1, 'a preparation keeps the level');
  assert.equal(warmed.at(-1), '0/1 keeps 4,0', 'the 4x target stays kept while the picture runs without MSAA');
  now = frames(race, kanda, now + 16, 1, 1);
  race.begin(now, hakone, 1);
  assert.equal(race.level, 0, 'a new course starts at full quality');
  assert.deepEqual(options, { sceneSamples: 4, giBounce: 1 });
  race.warm(scene, camera);
  assert.equal(warmed.length, 4, 'and warms its switches');
});

test('frames of a race not being driven (the attract race, a pause) are not timed, but a new course still restarts', () => {
  const { pass, warmed } = fakePass();
  const race = createRaceGovernor(pass);
  const kanda = {}, hakone = {};
  for (let now = 0; now < 8000; now += 25) race.begin(now, kanda, 0, true);
  assert.equal(race.level, 0, 'slow attract frames step nothing down');
  race.warm(scene, camera);
  assert.equal(warmed.length, 1, 'the first frame after the preparation still warms');
  let now = frames(race, kanda, 8000, 6);
  assert.equal(race.level, 1);
  race.begin(now += 25, hakone, 0, true);
  assert.equal(race.level, 0, 'the menus show a new course: full quality');
});

test('switching on again keeps a forced level; off restores full quality and releases the reduced target', () => {
  const { pass, options, kept } = fakePass();
  const race = createRaceGovernor(pass);
  race.force(2);
  assert.deepEqual(options, { sceneSamples: 0, giBounce: 0 });
  race.setEnabled(true);
  assert.equal(race.level, 2, 'already on: nothing changes');
  assert.equal(race.state().forced, 2);
  race.setEnabled(false);
  assert.deepEqual(options, { sceneSamples: 4, giBounce: 1 }, 'off restores full quality from a forced level');
  assert.deepEqual(kept.at(-1), []);
  assert.equal(race.level, 0);
  race.force(1);
  assert.equal(race.level, 0, 'a level cannot be forced while off');
});

test('the saved preference reaches a running governor, which warms its switches when switched back on', () => {
  const { pass, warmed } = fakePass();
  const race = createRaceGovernor(pass);
  race.warm(scene, camera);
  setFrameGovernorEnabled(false);
  assert.equal(race.enabled, false);
  race.warm(scene, camera);
  assert.equal(warmed.length, 1, 'off: nothing to warm');
  setFrameGovernorEnabled(true);
  assert.equal(race.enabled, true);
  race.warm(scene, camera);
  assert.equal(warmed.length, 2);
});

test('every step says what it changes', () => {
  const { pass } = fakePass();
  createRaceGovernor(pass);
  const handle = (globalThis as unknown as { window: { __soraFrameGovernor: { ladder: readonly string[]; changes: Record<string, string> } } })
    .window.__soraFrameGovernor;
  assert.deepEqual([...handle.ladder], [...GOVERNOR_LADDER]);
  for (const id of GOVERNOR_LADDER) assert.ok(handle.changes[id]!.length > 80, id);
});

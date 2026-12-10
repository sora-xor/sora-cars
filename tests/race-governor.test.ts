import assert from 'node:assert/strict';
import test from 'node:test';
import type * as THREE from 'three';
import { setFrameGovernorEnabled } from '../src/game/three/frame-governor.ts';
import { createRaceGovernor, GOVERNOR_GI_HOLD_MS, GOVERNOR_LADDER } from '../src/game/three/race-governor.ts';
import type { PixelArtPass } from '../src/game/three/pixel-art/pass.ts';

// The governor reads ?governor and the saved choice from the page: a minimal page with it on.
Object.assign(globalThis, { window: { location: { search: '?governor=on' }, localStorage: { getItem: () => null, setItem() {} } } });

const scene = {} as THREE.Scene, camera = {} as THREE.Camera;

/** The pass as the race governor sees it: its options, the kept sample counts and the warm-ups. */
function fakePass() {
  const options = { sceneSamples: 4, giBounce: 1 };
  const kept: number[][] = [];
  const warmed: string[] = [];
  /** Every configure and GI fade, in order, with the frame time they came at. */
  const log: { at: number; configure?: Partial<typeof options>; fade?: number }[] = [];
  const clock = { now: 0 };
  let grid = { artWidth: 835 };
  const pass = {
    options: () => ({ ...options }),
    configure: (next: Partial<typeof options>) => { Object.assign(options, next); log.push({ at: clock.now, configure: { ...next } }); },
    setGiFade: (fade: number) => { log.push({ at: clock.now, fade }); },
    keepSceneSamples: (samples: readonly number[]) => { kept.push([...samples]); },
    warmSwitches: () => { warmed.push(`${options.sceneSamples}/${options.giBounce} keeps ${kept.at(-1)?.join(',')}`); },
    grid: () => grid,
  };
  return { pass: pass as unknown as PixelArtPass, options, kept, warmed, log, clock, resize: () => { grid = { artWidth: 835 }; } };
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

test('the GI step fades its light out and back in; its passes stop only at the dark end', () => {
  const { pass, options, log, clock } = fakePass();
  const race = createRaceGovernor(pass);
  const kanda = {};
  // MSAA saves nothing here and GI saves its full cost only once its stage is off (the fade still runs its passes).
  const interval = () => (options.giBounce === 0 ? 1000 / 60 : 25);
  let now = 0;
  const drive = (ms: number) => { for (const end = now + ms; now < end; now += interval()) { clock.now = now; race.begin(now, kanda, 0); } };
  drive(8000);
  assert.equal(race.level, 2);
  assert.equal(race.state().reason, 'step helped', 'the GI step is judged on the frames after its fade');
  const off = log.findIndex(entry => entry.configure?.giBounce === 0);
  const fadeOut = log.slice(0, off).filter(entry => entry.fade !== undefined && entry.fade < 1);
  assert.ok(fadeOut.length >= 25, 'eased over many frames, not switched in one');
  for (let i = 1; i < fadeOut.length; i++) assert.ok(fadeOut[i]!.fade! < fadeOut[i - 1]!.fade!, 'darkening steadily');
  assert.ok(log[off]!.at - fadeOut[0]!.at >= 750, 'about 0.8 s');
  assert.ok(fadeOut.at(-1)!.fade! < 0.01, 'no light left when the stage stops');
  assert.equal(log.slice(0, off).filter(entry => entry.configure?.giBounce !== undefined).length, 0,
    'no configure (and no history reset) during the fade');
  // Ten seconds without a slow window, and the GI step's own hold (20 s since it faded out): the level above is tried,
  // the stage comes back with no light and fades it in.
  const mark = log.length;
  drive(GOVERNOR_GI_HOLD_MS + 4000);
  const on = log.findIndex((entry, i) => i >= mark && entry.configure?.giBounce === 1);
  assert.ok(on > 0, 'the level above is tried');
  assert.ok(log[on]!.at - fadeOut[0]!.at >= GOVERNOR_GI_HOLD_MS, 'not within the GI hold');
  assert.equal(log[on - 1]!.fade, 0, 'back on with no light');
  const fadeIn = log.slice(on + 1).filter(entry => entry.fade !== undefined);
  const full = fadeIn.findIndex(entry => entry.fade === 1);
  assert.ok(full >= 25, 'eased in');
  for (let i = 1; i <= full; i++) assert.ok(fadeIn[i]!.fade! >= fadeIn[i - 1]!.fade!, 'brightening steadily');
  assert.ok(fadeIn[full]!.at - log[on]!.at >= 750);
});

test('switching off, a forced level and a new course change the GI light at once', () => {
  const { pass, options, log } = fakePass();
  const race = createRaceGovernor(pass);
  race.force(2);
  assert.deepEqual(options, { sceneSamples: 0, giBounce: 0 }, 'forced: the end look at once');
  race.setEnabled(false);
  assert.deepEqual(options, { sceneSamples: 4, giBounce: 1 });
  assert.equal(log.filter(entry => entry.fade !== undefined).every(entry => entry.fade === 1), true, 'no fade');
  race.setEnabled(true);
  // Mid-fade, a new course restores the full light at once.
  const kanda = {}, hakone = {};
  let now = 0;
  for (; now < 8000 && race.level < 2; now += 25) race.begin(now, kanda, 0);
  for (const end = now + 300; now < end; now += 25) race.begin(now, kanda, 0);
  assert.equal(race.level, 2);
  assert.ok(log.at(-1)!.fade! > 0 && log.at(-1)!.fade! < 1 && options.giBounce === 1, 'fading out');
  race.begin(now += 25, hakone, 0);
  assert.equal(race.level, 0);
  assert.deepEqual(options, { sceneSamples: 4, giBounce: 1 });
  assert.equal(log.at(-1)!.fade ?? 1, 1, 'full light');
});

test('Codex review 3 #8: a round trip through the clean picture comes back at full quality', () => {
  const { pass, options, log } = fakePass();
  const race = createRaceGovernor(pass);
  const kanda = {};
  /** A slow machine's frames (25 ms) until the last level, then its fade's end. */
  const slow = (from: number) => {
    let at = from;
    for (const end = from + 20000; at < end && race.level < 2; at += 25) race.begin(at, kanda, 0);
    for (const end = at + 1000; at < end; at += 25) race.begin(at, kanda, 0);
    return at;
  };
  let now = slow(0);
  assert.equal(race.level, 2, 'a slow machine walked down');
  assert.deepEqual(options, { sceneSamples: 0, giBounce: 0 });
  // The world draws the clean picture for a while: the pixel pass is not drawn, and the governor lets its steps go.
  race.leave();
  assert.equal(race.level, 0);
  assert.deepEqual(options, { sceneSamples: 4, giBounce: 1 }, 'the configured picture, at once');
  assert.equal(log.at(-1)!.fade ?? 1, 1, 'no fade left running');
  const changes = log.length;
  race.leave(); race.leave();
  assert.equal(log.length, changes, 'leaving again changes nothing');
  // Back in the pixel picture, same course: it starts at full quality and is judged afresh.
  race.begin(now += 25, kanda, 0);
  assert.equal(race.level, 0);
  now = slow(now + 25);
  assert.ok(race.level >= 1, 'and still walks down on a slow machine');
  // A forced level (inspection) is kept, as a new course keeps it.
  race.force(1); race.leave();
  assert.equal(race.level, 1);
});

test('an instant change ends a fade the level did not cross; frame() alone advances fades too', () => {
  const { pass, options, log, clock } = fakePass();
  const race = createRaceGovernor(pass);
  const kanda = {};
  const interval = () => (options.giBounce === 0 ? 1000 / 60 : 25);
  let now = 0;
  for (; now < 8000; now += interval()) { clock.now = now; race.begin(now, kanda, 0); }
  assert.equal(race.level, 2);
  // Ten good seconds: the trial back to level 1 starts the fade in; mid-fade, force(1) (the level it is at) ends it.
  const mark = log.length;
  for (; log.slice(mark).filter(entry => entry.fade !== undefined && entry.fade > 0 && entry.fade < 1).length < 5; now += 1000 / 60) {
    clock.now = now; race.begin(now, kanda, 0);
  }
  assert.equal(race.level, 1);
  race.force(1);
  assert.equal(log.at(-1)!.fade, 1, 'the full light at once');
  assert.equal(options.giBounce, 1);
  assert.equal(race.state().forced, 1);
  // Through frame() only (no begin), a governed fade still runs and ends.
  race.force(null);
  const second = fakePass();
  const other = createRaceGovernor(second.pass);
  for (let t = 0; t < 20000; t += second.options.giBounce === 0 ? 1000 / 60 : 25) other.frame(t);
  assert.equal(other.level, 2);
  assert.equal(second.options.giBounce, 0, 'the fade ended and the stage is off');
  assert.ok(other.state().lastWindow!.at > 15000, 'windows are still judged');
});

test('the MSAA step asks the pass to restart its history with the new sample count; nothing else does', () => {
  const base = fakePass(), calls: [object, boolean | undefined][] = [];
  const pass = { ...(base.pass as unknown as Record<string, unknown>), configure: (next: object, reset?: boolean) => { calls.push([next, reset]); } };
  const race = createRaceGovernor(pass as unknown as PixelArtPass);
  race.force(1);
  race.force(null);
  assert.deepEqual(calls, [[{ sceneSamples: 0 }, true], [{ sceneSamples: 4 }, true]]);
});

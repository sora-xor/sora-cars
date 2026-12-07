import assert from 'node:assert/strict';
import test from 'node:test';
import { createFrameGovernor, type GovernorStep } from '../src/game/three/frame-governor.ts';

/**
 * The frame governor against whole cadences, frame by frame, with the race ladder's shape: step 0 (MSAA) changes at
 * once, step 1 (GI) holds 20 s between its fades. `intervalAt(level, t)` is the next drawn-frame interval at a level.
 */
const BUDGET = 1000 / 60, GI_HOLD = 20000, WINDOW = 300000;

interface Change { readonly at: number; readonly from: number; readonly to: number }

function drive(intervalAt: (level: number, t: number) => number, seconds: number) {
  const steps = [0, 1].map((i): GovernorStep => ({ id: `s${i}`, change: `s${i}`, holdMs: i === 1 ? GI_HOLD : 0, apply() {} }));
  const governor = createFrameGovernor(steps);
  const changes: Change[] = [];
  /** Frames as [start, interval, level] for the oracle checks. */
  const frames: [number, number, number][] = [];
  let now = 0, level = 0, giOff = 0;
  while (now < seconds * 1000) {
    const interval = intervalAt(governor.level, now);
    frames.push([now, interval, governor.level]);
    if (governor.level === 2) giOff += interval;
    governor.frame(now += interval);
    if (governor.level !== level) { changes.push({ at: now, from: level, to: governor.level }); level = governor.level; }
  }
  const crossesGi = (change: Change) => (change.from < 2) !== (change.to < 2);
  const gi = changes.filter(crossesGi).map(change => change.at);
  let most = 0;
  for (let i = 0, j = 0; i < changes.length; i++) {
    while (changes[i]!.at - changes[j]!.at >= WINDOW) j++;
    most = Math.max(most, i - j + 1);
  }
  const giGap = gi.slice(1).reduce((least, at, i) => Math.min(least, at - gi[i]!), Infinity);
  /** Longest stretch below full quality while full quality would be no slower than the level shown. */
  let stranded = 0, run = 0;
  for (const [start, interval, at] of frames) {
    if (at > 0 && intervalAt(0, start) <= intervalAt(at, start) + 1e-9) { run += interval; stranded = Math.max(stranded, run); } else run = 0;
  }
  const levelAt = (t: number) => { let shown = 0; for (const change of changes) if (change.at <= t) shown = change.to; return shown; };
  return { governor, changes, most, giGap, giOff, stranded, levelAt, frames };
}

const byLevel = (means: readonly number[]) => (level: number) => means[Math.min(level, means.length - 1)]!;
const describe = (run: ReturnType<typeof drive>) =>
  run.changes.map(change => `${(change.at / 1000).toFixed(1)}s ${change.from}>${change.to}`).join(' ');

test('frames paced from outside, 4 s at 30 ms and 4 s at 20 ms at every level, neither strand GI nor cycle it', () => {
  // Review 5: both cadences counted as slow, the run's average never reached the comparison, and GI stayed off 295 s.
  for (let shift = 0; shift < 8000; shift += 500) {
    const run = drive((_, t) => ((t + shift) % 8000 < 4000 ? 30 : 20), 300);
    const label = `shift ${shift}: ${describe(run)}`;
    assert.ok(run.most <= 6, `${run.most} changes in five minutes; ${label}`);
    assert.ok(run.giGap >= GI_HOLD, `GI fades ${run.giGap} ms apart; ${label}`);
    assert.ok(run.stranded <= 60000, `${(run.stranded / 1000).toFixed(1)} s below full quality for nothing; ${label}`);
    assert.ok(run.giOff <= 60000, `GI off ${(run.giOff / 1000).toFixed(1)} s; ${label}`);
  }
});

test('frames paced from outside, 3 s at 20 ms then 15 s at 60 fps, do not cycle the picture', () => {
  // Review 5: kept trials learned nothing and the next slow phase credited GI again: 32 changes, 31 crossing GI.
  for (let shift = 0; shift < 18000; shift += 1000) {
    const run = drive((_, t) => ((t + shift) % 18000 < 3000 ? 20 : BUDGET), 300);
    const label = `shift ${shift}: ${describe(run)}`;
    assert.ok(run.most <= 6, `${run.most} changes in five minutes; ${label}`);
    assert.ok(run.giGap >= GI_HOLD, `GI fades ${run.giGap} ms apart; ${label}`);
    assert.ok(run.stranded <= 60000, `${(run.stranded / 1000).toFixed(1)} s below full quality for nothing; ${label}`);
  }
});

test('when GI stops buying anything, the level that restores it is tried first', () => {
  // 30/24/20 ms by level for 12 s, then 36/30/30: level 1 gives GI back at the same 30 ms. Review 5: the trial jumped
  // from level 2 to 0, failed there and rolled back to 2, four times; GI stayed off 279 s.
  const run = drive((level, t) => (t < 12000 ? byLevel([30, 24, 20]) : byLevel([36, 30, 30]))(level), 300);
  const label = describe(run);
  const lastGiOff = Math.max(...run.frames.filter(([, , level]) => level === 2).map(([start]) => start));
  assert.ok(lastGiOff <= 40000, `GI off until ${(lastGiOff / 1000).toFixed(1)} s; ${label}`);
  assert.ok(run.most <= 6, `${run.most} changes in five minutes; ${label}`);
});

test('a passing slowdown at every level teaches no cadence that holds the picture slow', () => {
  // 40/30/16.7 ms by level, every level at 50 ms for three seconds. Review 5: the trial against the slowdown learned
  // a 46.5 ms cadence and the full picture ran at 25 fps until 46.8 s, where level 2 gives 60.
  for (const from of [9000, 39000, 99000]) {
    const run = drive((level, t) => (t >= from && t < from + 3000 ? 50 : byLevel([40, 30, BUDGET])(level)), 330);
    const label = `slowdown at ${from / 1000} s: ${describe(run)}`;
    let full = 0, above = 0;
    for (const [start, interval, level] of run.frames) {
      if (start >= from + 8000 && level === 0) full += interval;
      if (start >= from + 3000 && start < 240000 && level < 2) above += interval;
    }
    assert.equal(full, 0, `${(full / 1000).toFixed(1)} s at 25 fps after the slowdown; ${label}`);
    // Early on, at most one trial of level 1 (the frames at level 2 are at 60 fps, so the governor explores it), which
    // GI's own hold keeps 20 s. Known cost (dec 8): at 99 s, after the four changes of the descent and that trial,
    // the slowdown makes level 2 look useless, level 1 is tried and kept, and the step back down does not fit in the
    // change budget until those changes are five minutes old: level 1, at 33 fps, until 305 s.
    if (from < 99000) assert.ok(above <= 21000, `${(above / 1000).toFixed(1)} s above level 2 after the slowdown; ${label}`);
    else assert.ok(above <= 210000 && run.levelAt(320000) === 2, `${(above / 1000).toFixed(1)} s above level 2; ${label}`);
  }
});

test('once a learned cadence is dropped, a new slowdown steps down at once', () => {
  // 238 s at 20 ms at every level (a 50 Hz display), two seconds at 60 fps, then a real load that level 1 fixes.
  // Review 5: the cadence cleared at 240 s but the first step down waited until 394 s.
  const run = drive((level, t) => (t < 238000 ? 20 : t < 240000 ? BUDGET : byLevel([25, BUDGET])(level)), 300);
  const first = run.changes.find(change => change.at > 240000 && change.to > change.from);
  assert.ok(first && first.at <= 245000, `first step down after the load came at ${first ? (first.at / 1000).toFixed(1) : 'never'} s; ${describe(run)}`);
});

// --- Property tests over random cadences -------------------------------------------------------------------------

/** mulberry32 */
function random(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * A random cadence: segments of 2-90 s, each a GPU cost per level (the full picture 10-45 ms, MSAA saving 0-4 ms, GI
 * 0-6 ms) under a pace set from outside (the display, the browser, the main thread: 60 fps or 18-40 ms), so that
 * frames are paced from outside at every level, bound by the picture, or anything between.
 */
function randomCadence(seed: number, seconds: number) {
  const next = random(seed), segments: { start: number; end: number; at: readonly number[] }[] = [];
  const pick = <T>(values: readonly T[]) => values[Math.floor(next() * values.length)]!;
  for (let t = 0; t < seconds * 1000;) {
    const start = t;
    t += 2000 + next() * 88000;
    const outside = next() < 0.4 ? BUDGET : pick([18, 20, 22, 25, 30, 33, 40]);
    const full = 10 + next() * 35, msaa = next() * 4, gi = next() * 6;
    segments.push({ start, end: t, at: [full, full - msaa, full - msaa - gi].map(gpu => Math.max(outside, gpu, BUDGET)) });
  }
  let index = 0;
  return Object.assign((level: number, t: number) => {
    if (index > 0 && segments[index - 1]!.end > t) index = 0;
    while (segments[index]!.end <= t) index++;
    return segments[index]!.at[level]!;
  }, { segments });
}

test('property: whatever the cadence, at most six changes in five minutes and never two GI fades within 20 s', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const run = drive(randomCadence(seed, 900), 900);
    assert.ok(run.most <= 6, `seed ${seed}: ${run.most} changes in five minutes; ${describe(run)}`);
    assert.ok(run.giGap >= GI_HOLD, `seed ${seed}: GI fades ${run.giGap} ms apart; ${describe(run)}`);
  }
});

test('property: below full quality while full quality would be no slower, back within a minute in most cadences', () => {
  // Not in all: the governor sees only the frames of the level it shows. When those do not change (frames at 60 fps
  // below full quality while a load on the full picture went; the same slow frames from a new cause), only a trial
  // finds out, and trials are rationed by the change budget, which retries of a learned cadence share (dec 8: 300
  // random 15-minute cadences: within 60 s in 234, longest 162.3 s; the rules before: 114 and 247.9 s, with up to 21
  // changes in five minutes). The bounds below hold those numbers.
  const stranded: [number, number][] = [];
  for (let seed = 1; seed <= 300; seed++) stranded.push([drive(randomCadence(seed, 900), 900).stranded, seed]);
  stranded.sort((a, b) => b[0] - a[0]);
  const within = stranded.filter(([ms]) => ms <= 60000).length;
  const worst = stranded.slice(0, 5).map(([ms, seed]) => `${seed}:${(ms / 1000).toFixed(0)}s`).join(' ');
  assert.ok(within >= 230, `within a minute in ${within} of 300; worst ${worst}`);
  assert.ok(stranded[0]![0] <= 170000, `longest ${(stranded[0]![0] / 1000).toFixed(1)} s; worst ${worst}`);
});

test('property: frames paced from outside at a slow cadence bring the full picture back within a minute', () => {
  // Slow frames, every level alike for 70 s or more: the step buys nothing, which the governor can see whenever the
  // frames at its level are no quicker than those that asked for the step or differ from those it settled at (dec 8:
  // 287 of 315 such stretches within a minute, longest 89.6 s; the rules before: 193).
  let segments = 0, back = 0, longest = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const cadence = randomCadence(seed, 900), run = drive(cadence, 900);
    for (const { start, end, at } of cadence.segments) {
      if (end - start < 70000 || end > 900000 || at[0] !== at[2] || at[0] <= BUDGET * 1.1) continue;
      segments++;
      const reach = run.levelAt(start) === 0 ? 0 : (run.changes.find(change => change.at > start && change.to === 0)?.at ?? Infinity) - start;
      if (reach <= 60000) back++;
      longest = Math.max(longest, Math.min(reach, end - start));
    }
  }
  assert.ok(back >= 0.9 * segments, `full quality within a minute in ${back} of ${segments} paced stretches`);
  assert.ok(longest <= 90000, `longest ${(longest / 1000).toFixed(1)} s`);
});

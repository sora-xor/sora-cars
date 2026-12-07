/**
 * Frame-time governor for the race picture (its levels: race-governor.ts).
 *
 * It watches the intervals between drawn race frames: performance.now() at
 * each world draw, not GPU timer queries. While they stay over budget it steps
 * the picture down one prepared level at a time, in the order that changes the
 * look least. With headroom it sits at level 0, which is exactly the picture
 * without the governor. The levels' render paths are drawn once before they
 * can be needed (race-governor.ts `warm`), so a step compiles no shader and
 * allocates nothing mid-race.
 *
 * The rules (all in `governWindow`, a pure function), on active time (pauses
 * are cut out of the clock):
 * - A window (at least a second and ten drawn frames) is slow when its mean
 *   interval is over budget × 1.1 (under 54.5 fps against the game's 60). Two
 *   slow windows in a row step down one level.
 * - Each step down is on probation: each of the next two windows must be at
 *   least `minGain` below the mean of the two that caused it. If one is not,
 *   the next step is taken (judged against the same mean: a step can cost
 *   nothing in this light, GI by day); with none left, or no room for it, the
 *   picture goes back to the level the descent started from and that cadence
 *   becomes the budget (a 50 Hz display, the browser's battery saver, a busy
 *   main thread) until two windows in a row come back within the game's own,
 *   or until its wait is over (30 s, doubling) and the change budget has room
 *   for the whole way down and back.
 * - Below full quality the level above is tried (and rolled back after two
 *   failing windows, the wait before the next trial doubling up to
 *   `backoffMaxMs`; a long pause resets it; the frames the rolled-back trial
 *   measured become those the step is judged against):
 *   at once when the last two windows are no quicker than the frames that made
 *   the governor step into this level (the step buys nothing now; failing:
 *   slower than these frames); otherwise after `upAfterMs` without a slow
 *   window (failing: slow), or after `upAfterMs` at the level with slow frames
 *   (failing: slower than these frames), each after the trial wait.
 * - Limits on what the eye sees, whatever the frames do: `holdMs` between two
 *   changes; a step with its own hold (the GI fade: 20 s) changes no sooner
 *   after its last change; and at most `maxChanges` changes in any
 *   `changeWindowMs` of active time. A step down is taken only while the
 *   changes in that window plus the level after it stay within `maxChanges`,
 *   so the way back up always fits; a trial that only explores (the frames do
 *   not ask for it) also waits until its rollback would fit.
 * - An interval longer than `gapMs` (a pause, a hidden tab, loading) restarts
 *   the window, and runs of slow or good windows start again.
 * - While a step eases between its looks (the GI step fades) no window is
 *   judged, nor the interval that ends the fade: a step down is judged on its
 *   own frames, not on the fade.
 *
 * Off by default: ?governor=on for one visit, or setFrameGovernorEnabled(true),
 * which saves the choice under FRAME_GOVERNOR_KEY (a Settings row can call it).
 */

export const FRAME_GOVERNOR_KEY = 'sora-cars:frame-governor:v1';

export interface GovernorTuning {
  /** Drawn-frame budget: the game draws at most 60 frames a second. */
  readonly budgetMs: number;
  /** Shortest judged window of drawn frames. */
  readonly windowMs: number;
  /** Fewest intervals a window needs to be judged (a window waits for them). */
  readonly minFrames: number;
  /** A longer interval is a pause: the window restarts without counting it. */
  readonly gapMs: number;
  /** A pause this long starts a new session: the trial wait resets. */
  readonly sessionGapMs: number;
  /** Slow: mean interval over budget × slowRatio. */
  readonly slowRatio: number;
  /** Within the game's own budget: mean interval within budgetMs × goodRatio (a run of downWindows drops a learned cadence). */
  readonly goodRatio: number;
  /**
   * Consecutive slow windows before a step down; also rolls back a trial, the windows a step's probation takes, and
   * the run of windows within the game's own budget that drops a learned cadence.
   */
  readonly downWindows: number;
  /** Least time between two changes. */
  readonly holdMs: number;
  /** Time without a slow window, or at a level with slow frames, before trying the level above. */
  readonly upAfterMs: number;
  /** How long a step up stays on trial. */
  readonly trialMs: number;
  readonly backoffMs: number;
  readonly backoffMaxMs: number;
  /** A step down that cuts the mean interval by less than this fraction bought nothing. */
  readonly minGain: number;
  /** How long a learned cadence first lasts (then the steps are tried again), doubling up to backoffMaxMs while it is relearned. */
  readonly retryMs: number;
  /** At most this many changes in any changeWindowMs of active time. */
  readonly maxChanges: number;
  readonly changeWindowMs: number;
}

export const GOVERNOR_TUNING: GovernorTuning = {
  budgetMs: 1000 / 60, windowMs: 1000, minFrames: 10, gapMs: 250, sessionGapMs: 2000,
  slowRatio: 1.1, goodRatio: 1.04, downWindows: 2, holdMs: 3000, upAfterMs: 10000, trialMs: 3000,
  backoffMs: 10000, backoffMaxMs: 160000, minGain: 0.05, retryMs: 30000, maxChanges: 6, changeWindowMs: 300000,
};

export interface GovernorWindow {
  /** End of the window (ms of active time). */
  readonly at: number;
  readonly frames: number;
  /** Mean drawn-frame interval in ms. */
  readonly mean: number;
}

export interface GovernorState {
  readonly level: number;
  /** The means of the latest consecutive slow windows (at most downWindows). */
  readonly slow: readonly number[];
  /** Start of the current run of windows that were not slow. */
  readonly calmSince: number | null;
  /** Consecutive windows within the game's own budget (they drop a learned cadence). */
  readonly fast: number;
  readonly changedAt: number;
  /** When each step (by index) last changed: a step with its own hold changes no sooner after it. */
  readonly stepChangedAt: readonly number[];
  /** The times of the changes within changeWindowMs. */
  readonly changes: readonly number[];
  /**
   * A step up on trial: the level to return to, when it began, its consecutive failing windows and the windows seen.
   * `against`: the frames it is tried against (it fails only on windows slower than these); without, on slow windows.
   */
  readonly trial: {
    readonly from: number; readonly at: number; readonly slow: number; readonly windows: number; readonly against?: number;
  } | null;
  /**
   * Steps down on probation: the mean interval that caused the first, the level before it, and the windows seen
   * since the last with the slowest of their means.
   */
  readonly probe: { readonly before: number; readonly from: number; readonly windows: number; readonly worst: number } | null;
  /**
   * By level: the mean interval of the frames that made the governor step into it, or that the level above gave when
   * its trial was last rolled back (index 0 unused).
   */
  readonly before: readonly number[];
  /**
   * The frames this level gave when it was last judged (a credited step, a kept trial); NaN when not judged since the
   * last change. Slow frames that are still these explore no trial: nothing has changed.
   */
  readonly settled: number;
  readonly backoff: number;
  readonly nextTrialAt: number;
  /** A learned cadence the levels cannot beat (0: none), until when it holds, and how long the next one will. */
  readonly capMs: number;
  readonly capUntil: number;
  readonly capWait: number;
  readonly reason: string;
}

export function initialGovernorState(tuning: GovernorTuning = GOVERNOR_TUNING): GovernorState {
  return { level: 0, slow: [], calmSince: null, fast: 0, changedAt: -Infinity, stepChangedAt: [], changes: [], trial: null, probe: null,
    before: [], settled: NaN, backoff: tuning.backoffMs, nextTrialAt: -Infinity, capMs: 0, capUntil: -Infinity,
    capWait: tuning.retryMs, reason: 'start' };
}

const meanOf = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * One judged window: the next state. `levels` is the number of levels below full quality; `holds[i]`, step i's own
 * least time between two of its changes.
 */
export function governWindow(state: GovernorState, window: GovernorWindow, levels: number,
  tuning: GovernorTuning = GOVERNOR_TUNING, holds: readonly number[] = []): GovernorState {
  if (!(window.frames >= tuning.minFrames) || !Number.isFinite(window.mean) || !Number.isFinite(window.at)) return state;
  const at = window.at;
  const slow = window.mean > Math.max(tuning.budgetMs, state.capMs) * tuning.slowRatio;
  // Frames back within the game's own budget for a run of windows: the learned cadence no longer applies (and the next
  // one starts with the shortest wait). Its wait over, the steps may be tried again (a probe that a passing load
  // spoilt) once the change budget has room for the whole way down and back.
  const fast = window.mean <= tuning.budgetMs * tuning.goodRatio ? state.fast + 1 : 0;
  const changes = state.changes.filter(time => at - time < tuning.changeWindowMs);
  const cleared = fast >= tuning.downWindows;
  const capMs = cleared || (at >= state.capUntil && changes.length + levels + 2 <= tuning.maxChanges) ? 0 : state.capMs;
  let current: GovernorState = { ...state, fast, capMs, changes, capWait: cleared ? tuning.retryMs : state.capWait };
  /** Whether the level may change to `to` now with `keep` more changes in hand (the way back up, a rollback). */
  const may = (to: number, keep: number): boolean => {
    if (at - current.changedAt < tuning.holdMs || current.changes.length + 1 + keep > tuning.maxChanges) return false;
    for (let i = Math.min(to, current.level); i < Math.max(to, current.level); i++)
      if (at - (current.stepChangedAt[i] ?? -Infinity) < (holds[i] ?? 0)) return false;
    return true;
  };
  const change = (to: number, reason: string, extra: Partial<GovernorState> = {}): GovernorState => {
    const stepChangedAt = current.stepChangedAt.slice();
    for (let i = Math.min(to, current.level); i < Math.max(to, current.level); i++) stepChangedAt[i] = at;
    return { ...current, level: to, slow: [], calmSince: null, changedAt: at, stepChangedAt, changes: [...current.changes, at],
      trial: null, probe: null, settled: NaN, reason, ...extra };
  };
  /**
   * A step down keeps room for the way back up (one change a level), so changes in the window plus the level stay
   * within maxChanges and a step up always fits. A trial that only explores keeps room for its rollback as well.
   */
  const mayDown = (to: number) => may(to, to);
  const failedTrial = (): Partial<GovernorState> => {
    const backoff = Math.min(current.backoff * 2, tuning.backoffMaxMs);
    return { backoff, nextTrialAt: at + backoff };
  };

  if (current.trial) {
    const { against, from } = current.trial;
    const failing = against === undefined ? slow : window.mean > against * (1 + tuning.minGain);
    const trialSlow = failing ? current.trial.slow + 1 : 0, windows = current.trial.windows + 1;
    const rollback = trialSlow >= tuning.downWindows;
    // With no room left in the change budget the trial stands (the level above, as without the governor); a rollback
    // that waits for its gates (a fading step's own hold) keeps the trial open.
    const room = current.changes.length + 1 + from <= tuning.maxChanges;
    // A rollback has measured the level above again: the step into `from` now buys nothing only against these frames.
    if (rollback && room && mayDown(from)) {
      const measured = current.before.slice(); measured[from] = window.mean;
      return change(from, 'trial rolled back', { ...failedTrial(), before: measured });
    }
    // A trial lasts its time and at least the windows a rollback needs (very slow frames make long windows).
    if ((rollback && room) || at - current.trial.at < tuning.trialMs || windows < tuning.downWindows)
      return { ...current, trial: { ...current.trial, slow: trialSlow, windows }, calmSince: null };
    // The trial is kept, and this window is judged as any other (a slow one counts toward the next step down).
    current = { ...current, trial: null, settled: window.mean, reason: rollback ? 'trial kept: no room to roll back' : 'trial kept' };
  }

  if (current.probe) {
    const { before, from } = current.probe;
    const windows = current.probe.windows + 1, worst = Math.max(current.probe.worst, window.mean);
    const probe = { ...current.probe, windows, worst };
    if (windows < tuning.downWindows) return { ...current, probe };
    // A step is credited only when every window it is judged on beat the mean that caused it: one quiet window from
    // a passing load must not take the credit.
    if (worst <= before * (1 - tuning.minGain)) current = { ...current, probe: null, settled: worst, reason: 'step helped' };
    else {
      // No gain yet: a later step may still help (no GI saving by day, a small MSAA saving at night), judged against the
      // same mean. With none left (or no room for one), go back and take that cadence as the budget. Either waits for
      // its gates, still on probation.
      const next = current.level + 1;
      if (next <= levels && current.changes.length + 1 + next <= tuning.maxChanges) {
        if (!mayDown(next)) return { ...current, probe };
        const stepped = current.before.slice(); stepped[next] = before;
        return change(next, 'trying the next step', { probe: { before, from, windows: 0, worst: 0 }, before: stepped });
      }
      if (!may(from, 0)) return { ...current, probe };
      return change(from, 'steps did not help',
        { capMs: before, capUntil: at + current.capWait, capWait: Math.min(current.capWait * 2, tuning.backoffMaxMs) });
    }
  }

  const level = current.level;
  if (slow) {
    const run = [...current.slow, window.mean].slice(-tuning.downWindows), recent = meanOf(run);
    if (run.length >= tuning.downWindows) {
      // Slow frames try the level above against them: at once when the step into this level buys nothing now (these
      // frames are no quicker than the ones that asked for it; then the full picture is worth a trial even without
      // room to roll it back), else after a while at the level once they are no longer the frames it settled at (the
      // load changed), when the rollback fits.
      const useless = level > 0 && recent >= (current.before[level] ?? Infinity) * (1 - tuning.minGain);
      const changed = !(Math.abs(recent / current.settled - 1) <= 2 * tuning.minGain);
      if (level > 0 && at >= current.nextTrialAt && (useless || (changed && at - current.changedAt >= tuning.upAfterMs))
          && may(level - 1, useless ? 0 : level + 1))
        return change(level - 1, useless ? 'the step buys nothing now' : 'trying the level above against slow frames',
          { trial: { from: level, at, slow: 0, windows: 0, against: Math.max(...run) } });
      if (level < levels && mayDown(level + 1)) {
        const stepped = current.before.slice(); stepped[level + 1] = recent;
        return change(level + 1, 'slow', { probe: { before: recent, from: level, windows: 0, worst: 0 }, before: stepped });
      }
    }
    return { ...current, slow: run, calmSince: null };
  }
  // Not slow: a run of these tries the level above. Frames held by something else at a cadence just over budget (not
  // good, not slow) must not keep a step that a passing load made look useful.
  const since = current.calmSince ?? at - tuning.windowMs;
  if (level > 0 && at - since >= tuning.upAfterMs && at >= current.nextTrialAt) {
    // Within the game's budget, a trial that could not be rolled back would cost smooth frames: it waits for room for
    // its rollback (and the climb after it) and fails on slow windows. Frames over budget yet not slow are held at a
    // learned cadence, which the steps did not beat: the step buys nothing, and the trial goes as for that, against
    // these frames.
    const over = window.mean > tuning.budgetMs * tuning.slowRatio;
    if (may(level - 1, over ? 0 : level + 1))
      return change(level - 1, 'trying the level above', { trial: { from: level, at, slow: 0, windows: 0, ...(over ? { against: window.mean } : {}) } });
  }
  return { ...current, slow: [], calmSince: since };
}

/**
 * A prepared quality change: `apply(true)` takes it, `apply(false)` restores the full picture. A step may ease between
 * the two looks over a few frames (the GI step fades): `instant` (switching off, a forced level, a new course) asks
 * for the end look at once, and while `settling` reports true no window is judged, so a step is judged on its own
 * frames, not on the fade.
 */
export interface GovernorStep {
  readonly id: string;
  /** What the eye sees when this step is taken. */
  readonly change: string;
  apply(reduced: boolean, instant?: boolean): void;
  /** Least time between two changes of this step (a change the eye reads as an event: the GI fade). */
  readonly holdMs?: number;
  settling?(): boolean;
  /** Ends any easing at once, at the look the step is heading for (a forced level, switching off, a new course). */
  finish?(): void;
}

export interface GovernorSnapshot {
  readonly enabled: boolean;
  readonly forced: number | null;
  readonly level: number;
  readonly steps: readonly string[];
  readonly capMs: number;
  readonly reason: string;
  readonly changes: number;
  readonly lastWindow: GovernorWindow | null;
}

export interface FrameGovernor {
  /** Once per drawn race frame, before it renders. */
  frame(now: number): void;
  readonly level: number;
  readonly enabled: boolean;
  /** Off restores full quality and drops any forced level; the current setting again changes nothing. */
  setEnabled(enabled: boolean): void;
  /** Hold a level (screenshots, benchmarks); null resumes governing from level 0. Ignored while off, and for non-finite levels. */
  force(level: number | null): void;
  /** Start afresh at full quality (a new course): forget the learned cadence, the trial wait and the window. */
  restart(): void;
  state(): GovernorSnapshot;
}

export function createFrameGovernor(steps: readonly GovernorStep[], options: { enabled?: boolean; tuning?: GovernorTuning } = {}): FrameGovernor {
  const tuning = options.tuning ?? GOVERNOR_TUNING;
  let enabled = options.enabled ?? true;
  let forced: number | null = null;
  let state = initialGovernorState(tuning);
  let applied = 0, changes = 0;
  // `paused` is the time cut out of the clock by pauses: the rules see active time.
  let last = NaN, paused = 0, windowStart = NaN, windowSum = 0, windowFrames = 0;
  let lastWindow: GovernorWindow | null = null;

  const holds = steps.map(step => step.holdMs ?? 0);
  const clampLevel = (level: number) => Math.max(0, Math.min(steps.length, Math.round(level)));
  const restartWindow = (now: number) => { windowStart = now; windowSum = 0; windowFrames = 0; };
  /** Steps are cumulative: level n takes the first n. Restore in reverse order. */
  const move = (level: number, instant: boolean) => {
    const target = clampLevel(level);
    if (target > applied) for (let i = applied; i < target; i++) steps[i]!.apply(true, instant);
    else for (let i = applied - 1; i >= target; i--) steps[i]!.apply(false, instant);
    applied = target;
  };
  const apply = (level: number, instant = false) => {
    if (clampLevel(level) !== applied) { move(level, instant); changes++; }
    // A step the level did not cross may still be easing (a fade back in at level 0): an instant change ends it too.
    if (instant) for (const step of steps) step.finish?.();
  };
  const settling = () => {
    for (const step of steps) if (step.settling?.()) return true;
    return false;
  };
  /** Whether a step was easing at the last frame: the interval that ends a fade was still drawn with it. */
  let easing = false;
  const reset = () => { state = initialGovernorState(tuning); last = NaN; };

  const governor: FrameGovernor = {
    frame(now) {
      if (!enabled || forced !== null || !Number.isFinite(now)) { last = NaN; return; }
      if (!Number.isFinite(last) || now - last > tuning.gapMs || now < last) {
        if (Number.isFinite(last) && now > last) {
          // A pause: cut it out of the clock, and start the runs of slow and good windows again.
          paused += now - last;
          state = { ...state, slow: [], calmSince: null, fast: 0, trial: state.trial && { ...state.trial, slow: 0 } };
          if (now - last > tuning.sessionGapMs)
            state = { ...state, backoff: tuning.backoffMs, nextTrialAt: -Infinity, capWait: tuning.retryMs };
        }
        last = now; restartWindow(now); return;
      }
      // A step still easing between looks: its frames are not judged (active time still runs), nor the interval that
      // ends the fade.
      const wasEasing = easing;
      easing = settling();
      if (easing || wasEasing) { last = now; restartWindow(now); return; }
      windowSum += now - last; windowFrames++; last = now;
      if (now - windowStart < tuning.windowMs || windowFrames < tuning.minFrames) return;
      lastWindow = { at: now - paused, frames: windowFrames, mean: windowSum / windowFrames };
      state = governWindow(state, lastWindow, steps.length, tuning, holds);
      restartWindow(now);
      apply(state.level);
    },
    get level() { return applied; },
    get enabled() { return enabled; },
    setEnabled(next) {
      if (next === enabled) return;
      enabled = next; forced = null;
      reset(); apply(0, true);
    },
    force(level) {
      if (!enabled || (level !== null && !Number.isFinite(level))) return;
      forced = level === null ? null : clampLevel(level);
      reset(); apply(forced ?? 0, true);
    },
    restart() {
      reset();
      if (forced === null) apply(0, true);
    },
    state() {
      return { enabled, forced, level: applied, steps: steps.slice(0, applied).map(step => step.id), capMs: state.capMs,
        reason: state.reason, changes, lastWindow };
    },
  };
  return governor;
}

let governorPreference: boolean | undefined;

/**
 * Off by default (dec 7: until the owner decides on a Settings row). ?governor=off|on overrides the saved choice for
 * one visit; setFrameGovernorEnabled saves one.
 */
export function getFrameGovernorEnabled(): boolean {
  if (governorPreference !== undefined) return governorPreference;
  try {
    const param = new URLSearchParams(window.location.search).get('governor');
    if (param === 'off' || param === 'on') return governorPreference = param === 'on';
    const saved = window.localStorage.getItem(FRAME_GOVERNOR_KEY);
    if (saved === 'off' || saved === 'on') return governorPreference = saved === 'on';
  } catch { /* Without browser storage the governor stays off. */ }
  return governorPreference = false;
}

const listeners = new Set<(enabled: boolean) => void>();

/** Saves the choice and applies it to every running governor. */
export function setFrameGovernorEnabled(enabled: boolean): void {
  governorPreference = enabled;
  try { window.localStorage.setItem(FRAME_GOVERNOR_KEY, enabled ? 'on' : 'off'); }
  catch { /* Keep the choice for this visit when storage is unavailable. */ }
  for (const listener of [...listeners]) listener(enabled);
}

/** Follow later preference changes; returns the unsubscribe function. */
export function onFrameGovernorPreference(listener: (enabled: boolean) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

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
 *   slow windows in a row step down one level; at least `holdMs` passes
 *   between two steps down.
 * - Each step down is on probation: each of the next two windows must be at
 *   least `minGain` below the mean that caused it. If one is not, the next step
 *   is taken at once and judged against the same mean (a step can cost nothing
 *   in this light: GI by day). If no step helps, the cadence is set by
 *   something they cannot change (a 50 Hz display, the browser's battery saver,
 *   a busy main thread): the picture goes back to the last level that helped,
 *   and that cadence becomes the budget until two windows in a row come back
 *   within the game's own (budget × 1.04), or until a wait (30 s, doubling to
 *   160 s while steps keep failing) is over and the steps may be tried again.
 * - After `upAfterMs` without a slow window it tries the level above. Two slow
 *   windows in a row before `trialMs` is up (and before two windows are seen)
 *   roll the trial back, and the wait before the next trial doubles (up to
 *   `backoffMaxMs`); a long pause (a menu, a course load) resets both waits.
 * - At the lowest level, two slow windows as slow as those that started the
 *   descent mean the reduced picture may buy nothing now (something else
 *   paces the frames): the level above is tried against them, and rolled back
 *   only if its frames are slower still (same doubling wait).
 * - An interval longer than `gapMs` (a pause, a hidden tab, loading) restarts
 *   the window, and runs of slow or good windows start again.
 * - While a step eases between its looks (the GI step fades) no window is
 *   judged, nor the interval that ends the fade: a step down is judged on its
 *   own frames, not on the fade.
 *
 * Off: ?governor=off for one visit, or setFrameGovernorEnabled(false), which
 * saves the choice under FRAME_GOVERNOR_KEY (a Settings row can call it).
 * Automated browsers start with it off (getFrameGovernorEnabled).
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
  /** Least time between a change and the next step down. */
  readonly holdMs: number;
  /** Time without a slow window before trying the level above. */
  readonly upAfterMs: number;
  /** How long a step up stays on trial. */
  readonly trialMs: number;
  readonly backoffMs: number;
  readonly backoffMaxMs: number;
  /** After steps that did not help, the first wait before they may be tried again (doubling up to backoffMaxMs). */
  readonly retryMs: number;
  /** A step down that cuts the mean interval by less than this fraction bought nothing. */
  readonly minGain: number;
}

export const GOVERNOR_TUNING: GovernorTuning = {
  budgetMs: 1000 / 60, windowMs: 1000, minFrames: 10, gapMs: 250, sessionGapMs: 2000,
  slowRatio: 1.1, goodRatio: 1.04, downWindows: 2, holdMs: 3000, upAfterMs: 10000, trialMs: 3000,
  backoffMs: 10000, backoffMaxMs: 160000, retryMs: 30000, minGain: 0.05,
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
  /** Consecutive slow windows and their summed means. */
  readonly slow: number;
  readonly slowSum: number;
  /** Start of the current run of windows that were not slow. */
  readonly calmSince: number | null;
  /** Consecutive windows within the game's own budget (they drop a learned cadence). */
  readonly fast: number;
  readonly changedAt: number;
  /**
   * A step up on trial: the level to return to, when it began, its consecutive failing windows and the windows seen.
   * `against`: a comparative trial (the lowest level was slow anyway), which fails only on windows slower than this mean.
   */
  readonly trial: {
    readonly from: number; readonly at: number; readonly slow: number; readonly windows: number; readonly against?: number;
  } | null;
  /**
   * Steps down on probation: the mean interval that caused the first, the level before it, and the windows seen
   * since the last with the slowest of their means.
   */
  readonly probe: { readonly before: number; readonly from: number; readonly windows: number; readonly worst: number } | null;
  readonly backoff: number;
  readonly nextTrialAt: number;
  /** A learned cadence the levels cannot beat (0: none). */
  readonly capMs: number;
  /** After steps that did not help: when the cadence is dropped and steps may be tried again, and the next wait. */
  readonly retryAt: number;
  readonly retryBackoff: number;
  /** The credited descent below `from`: the mean interval that started it (dropped once a level at `from` is kept). */
  readonly descent: { readonly before: number; readonly from: number } | null;
  readonly reason: string;
}

export function initialGovernorState(tuning: GovernorTuning = GOVERNOR_TUNING): GovernorState {
  return { level: 0, slow: 0, slowSum: 0, calmSince: null, fast: 0, changedAt: -Infinity, trial: null, probe: null, backoff: tuning.backoffMs,
    nextTrialAt: -Infinity, capMs: 0, retryAt: -Infinity, retryBackoff: tuning.retryMs, descent: null, reason: 'start' };
}

/** One judged window: the next state. `levels` is the number of levels below full quality. */
export function governWindow(state: GovernorState, window: GovernorWindow, levels: number,
  tuning: GovernorTuning = GOVERNOR_TUNING): GovernorState {
  if (!(window.frames >= tuning.minFrames) || !Number.isFinite(window.mean) || !Number.isFinite(window.at)) return state;
  const at = window.at;
  const budget = Math.max(tuning.budgetMs, state.capMs);
  const slow = window.mean > budget * tuning.slowRatio;
  // Frames back within the game's own budget for a run of windows, or the wait after the failed steps is over: the
  // learned cadence no longer applies (a probe one passing load spoiled is tried again, at a doubling interval).
  const fast = window.mean <= tuning.budgetMs * tuning.goodRatio ? state.fast + 1 : 0;
  const capMs = state.capMs > 0 && (fast >= tuning.downWindows || at >= state.retryAt) ? 0 : state.capMs;
  let current: GovernorState = { ...state, fast, capMs };
  const change = (level: number, reason: string, extra: Partial<GovernorState> = {}): GovernorState =>
    ({ ...current, level, slow: 0, slowSum: 0, calmSince: null, changedAt: at, trial: null, probe: null, reason, ...extra });

  if (current.trial) {
    const { against } = current.trial;
    const failing = against === undefined ? slow : window.mean > against * (1 + tuning.minGain);
    const trialSlow = failing ? current.trial.slow + 1 : 0, windows = current.trial.windows + 1;
    if (trialSlow >= tuning.downWindows) {
      const backoff = Math.min(current.backoff * 2, tuning.backoffMaxMs);
      return change(current.trial.from, 'trial rolled back', { backoff, nextTrialAt: at + backoff });
    }
    // A trial lasts its time and at least the windows a rollback needs (very slow frames make long windows).
    if (at - current.trial.at < tuning.trialMs || windows < tuning.downWindows)
      return { ...current, trial: { ...current.trial, slow: trialSlow, windows }, calmSince: null };
    // The trial is kept, and this window is judged as any other (a slow one counts toward the next step down).
    const descent = current.descent && current.level > current.descent.from ? current.descent : null;
    current = against === undefined ? { ...current, trial: null, descent, reason: 'trial kept' }
      // The level below bought nothing against these frames: their cadence is learned, as when steps did not help.
      : { ...current, trial: null, descent, reason: 'trial kept: steps no longer help', capMs: against,
        retryAt: at + current.retryBackoff, retryBackoff: Math.min(current.retryBackoff * 2, tuning.backoffMaxMs) };
  }

  if (current.probe) {
    const { before, from } = current.probe;
    const windows = current.probe.windows + 1, worst = Math.max(current.probe.worst, window.mean);
    if (windows < tuning.downWindows) return { ...current, probe: { ...current.probe, windows, worst } };
    // A step is credited only when every window it is judged on beat the mean that caused it: one quiet window from
    // a passing load must not take the credit.
    if (worst > before * (1 - tuning.minGain)) {
      // No gain yet: a later step may still help (no GI saving by day, a small MSAA saving at night), so take it, judged
      // against the same mean. With none left, go back to the last level that helped and take that cadence as the budget.
      if (current.level < levels) return change(current.level + 1, 'trying the next step', { probe: { before, from, windows: 0, worst: 0 } });
      return change(from, 'steps did not help', { capMs: before, retryAt: at + current.retryBackoff,
        retryBackoff: Math.min(current.retryBackoff * 2, tuning.backoffMaxMs), descent: null });
    }
    // The retry wait keeps doubling (a long pause resets it): frames paced from outside can credit a step by chance.
    current = { ...current, probe: null, reason: 'step helped', descent: current.descent ?? { before, from } };
  }

  if (slow) {
    const run = current.slow + 1, sum = current.slowSum + window.mean;
    if (run >= tuning.downWindows && at - current.changedAt >= tuning.holdMs) {
      if (at >= current.retryAt && current.level < levels)
        return change(current.level + 1, 'slow', { probe: { before: sum / run, from: current.level, windows: 0, worst: 0 } });
      // At the lowest level, frames as slow as those that started the descent: either the scene got heavier or something
      // else paces them now (another load, the browser), and then the reduced picture buys nothing. The level the descent
      // started from is tried against these frames: kept unless its frames are slower still (the trial waits, doubling,
      // as any other).
      if (current.level === levels && current.descent && sum / run > current.descent.before * (1 - tuning.minGain)
          && at >= current.nextTrialAt)
        return change(current.descent.from, 'steps may no longer help', { trial: { from: current.level, at, slow: 0, windows: 0, against: sum / run } });
    }
    return { ...current, slow: run, slowSum: sum, calmSince: null };
  }
  // Not slow: a run of these tries the level above. Frames held by something else at a cadence just over budget (not
  // good, not slow) must not keep a step that a passing load made look useful.
  const since = current.calmSince ?? at - tuning.windowMs;
  if (current.level > 0 && at - since >= tuning.upAfterMs && at >= current.nextTrialAt && at - current.changedAt >= tuning.holdMs)
    return change(current.level - 1, 'trying the level above', { trial: { from: current.level, at, slow: 0, windows: 0 } });
  return { ...current, slow: 0, slowSum: 0, calmSince: since };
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
          state = { ...state, slow: 0, slowSum: 0, calmSince: null, fast: 0, trial: state.trial && { ...state.trial, slow: 0 } };
          if (now - last > tuning.sessionGapMs)
            state = { ...state, backoff: tuning.backoffMs, nextTrialAt: -Infinity, retryBackoff: tuning.retryMs, retryAt: -Infinity };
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
      state = governWindow(state, lastWindow, steps.length, tuning);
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
 * On by default. ?governor=off|on overrides the saved choice for one visit.
 * Automated browsers (navigator.webdriver: the picture reviews, paired timings
 * and tests) start with it off, so a loaded machine cannot change their
 * frames; ?governor=on turns it on for them.
 */
export function getFrameGovernorEnabled(): boolean {
  if (governorPreference !== undefined) return governorPreference;
  try {
    const param = new URLSearchParams(window.location.search).get('governor');
    if (param === 'off' || param === 'on') return governorPreference = param === 'on';
    if (navigator.webdriver) return governorPreference = false;
    const saved = window.localStorage.getItem(FRAME_GOVERNOR_KEY);
    if (saved === 'off' || saved === 'on') return governorPreference = saved === 'on';
  } catch { /* Without browser storage the governor stays on. */ }
  return governorPreference = true;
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

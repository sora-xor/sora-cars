/**
 * Frame-time governor for the race picture (its levels: race-governor.ts).
 *
 * It watches the intervals between drawn race frames: performance.now() at
 * each world draw, not GPU timer queries. While they stay over budget it steps
 * the picture down one prepared level at a time, in the order that changes the
 * look least. With headroom it sits at level 0, which is exactly the picture
 * without the governor. Every level is drawn once before it can be needed
 * (`rehearse`), so a step compiles no shader and allocates nothing mid-race.
 *
 * The rules (all in `governWindow`, a pure function), on active time (pauses
 * are cut out of the clock):
 * - A window (at least a second and ten drawn frames) is slow when its mean
 *   interval is over budget × 1.1 (under 54.5 fps against the game's 60), good
 *   when it is within budget × 1.04. Two slow windows in a row step down one
 *   level; at least `holdMs` passes between two steps down.
 * - Each step down is on probation: the mean of the next two windows must be at
 *   least `minGain` below the mean that caused it. If it is not, the next step
 *   is taken at once and judged against the same mean (a step can cost nothing
 *   in this light: GI by day). If no step helps, the cadence is set by
 *   something they cannot change (a 50 Hz display, the browser's battery saver,
 *   a busy main thread): the picture goes back to the last level that helped,
 *   and that cadence becomes the budget until frames come back within the
 *   game's own.
 * - After `upAfterMs` of good windows it tries the level above. Two slow
 *   windows in a row before `trialMs` is up roll the trial back, and the wait
 *   before the next trial doubles (up to `backoffMaxMs`); a long pause (a menu,
 *   a course load) resets that wait.
 * - An interval longer than `gapMs` (a pause, a hidden tab, loading) restarts
 *   the window, and runs of slow or good windows start again.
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
  /** Good: mean interval within budget × goodRatio. */
  readonly goodRatio: number;
  /** Consecutive slow windows before a step down; also rolls back a trial, and the windows a step's probation takes. */
  readonly downWindows: number;
  /** Least time between a change and the next step down. */
  readonly holdMs: number;
  /** Sustained good time before trying the level above. */
  readonly upAfterMs: number;
  /** How long a step up stays on trial. */
  readonly trialMs: number;
  readonly backoffMs: number;
  readonly backoffMaxMs: number;
  /** A step down that cuts the mean interval by less than this fraction bought nothing. */
  readonly minGain: number;
}

export const GOVERNOR_TUNING: GovernorTuning = {
  budgetMs: 1000 / 60, windowMs: 1000, minFrames: 10, gapMs: 250, sessionGapMs: 2000,
  slowRatio: 1.1, goodRatio: 1.04, downWindows: 2, holdMs: 3000, upAfterMs: 10000, trialMs: 3000,
  backoffMs: 10000, backoffMaxMs: 160000, minGain: 0.05,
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
  /** Start of the current run of good windows. */
  readonly goodSince: number | null;
  readonly changedAt: number;
  /** A step up on trial: the level to return to, when it began, and its consecutive slow windows. */
  readonly trial: { readonly from: number; readonly at: number; readonly slow: number } | null;
  /** Steps down on probation: the mean interval that caused the first, the level before it, and the windows seen since the last. */
  readonly probe: { readonly before: number; readonly from: number; readonly windows: number; readonly sum: number } | null;
  readonly backoff: number;
  readonly nextTrialAt: number;
  /** A learned cadence the levels cannot beat (0: none). */
  readonly capMs: number;
  readonly reason: string;
}

export function initialGovernorState(tuning: GovernorTuning = GOVERNOR_TUNING): GovernorState {
  return { level: 0, slow: 0, slowSum: 0, goodSince: null, changedAt: -Infinity, trial: null, probe: null, backoff: tuning.backoffMs,
    nextTrialAt: -Infinity, capMs: 0, reason: 'start' };
}

/** One judged window: the next state. `levels` is the number of levels below full quality. */
export function governWindow(state: GovernorState, window: GovernorWindow, levels: number,
  tuning: GovernorTuning = GOVERNOR_TUNING): GovernorState {
  if (!(window.frames >= tuning.minFrames) || !Number.isFinite(window.mean) || !Number.isFinite(window.at)) return state;
  const budget = Math.max(tuning.budgetMs, state.capMs);
  const slow = window.mean > budget * tuning.slowRatio;
  const good = window.mean <= budget * tuning.goodRatio;
  const at = window.at;
  // Frames back within the game's own budget: a learned cadence no longer applies.
  const capMs = state.capMs > 0 && window.mean <= tuning.budgetMs * tuning.goodRatio ? 0 : state.capMs;
  let current: GovernorState = { ...state, capMs };
  const change = (level: number, reason: string, extra: Partial<GovernorState> = {}): GovernorState =>
    ({ ...current, level, slow: 0, slowSum: 0, goodSince: null, changedAt: at, trial: null, probe: null, reason, ...extra });

  if (current.trial) {
    if (at - current.trial.at >= tuning.trialMs) {
      // The trial's time is up: it is kept, and this window is judged as any other.
      current = { ...current, trial: null, reason: 'trial kept' };
    } else {
      const trialSlow = slow ? current.trial.slow + 1 : 0;
      if (trialSlow >= tuning.downWindows) {
        const backoff = Math.min(current.backoff * 2, tuning.backoffMaxMs);
        return change(current.trial.from, 'trial rolled back', { backoff, nextTrialAt: at + backoff });
      }
      return { ...current, trial: { ...current.trial, slow: trialSlow }, goodSince: null };
    }
  }

  if (current.probe) {
    const { before, from } = current.probe;
    const windows = current.probe.windows + 1, sum = current.probe.sum + window.mean;
    if (windows < tuning.downWindows) return { ...current, probe: { ...current.probe, windows, sum } };
    if (sum / windows > before * (1 - tuning.minGain)) {
      // No gain yet: a later step may still help (no GI saving by day, a small MSAA saving at night), so take it, judged
      // against the same mean. With none left, go back to the last level that helped and take that cadence as the budget.
      if (current.level < levels) return change(current.level + 1, 'trying the next step', { probe: { before, from, windows: 0, sum: 0 } });
      return change(from, 'steps did not help', { capMs: before });
    }
    current = { ...current, probe: null, reason: 'step helped' };
  }

  if (slow) {
    const run = current.slow + 1, sum = current.slowSum + window.mean;
    if (run >= tuning.downWindows && at - current.changedAt >= tuning.holdMs && current.level < levels)
      return change(current.level + 1, 'slow', { probe: { before: sum / run, from: current.level, windows: 0, sum: 0 } });
    return { ...current, slow: run, slowSum: sum, goodSince: null };
  }
  const next: GovernorState = { ...current, slow: 0, slowSum: 0 };
  if (!good) return { ...next, goodSince: null };
  const since = current.goodSince ?? at - tuning.windowMs;
  if (current.level > 0 && at - since >= tuning.upAfterMs && at >= current.nextTrialAt && at - current.changedAt >= tuning.holdMs)
    return change(current.level - 1, 'trying the level above', { trial: { from: current.level, at, slow: 0 } });
  return { ...next, goodSince: since };
}

/** A prepared quality change: `apply(true)` takes it, `apply(false)` restores the full picture. */
export interface GovernorStep {
  readonly id: string;
  /** What the eye sees when this step is taken. */
  readonly change: string;
  apply(reduced: boolean): void;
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
  /** Off restores full quality and drops any forced level. */
  setEnabled(enabled: boolean): void;
  /** Hold a level (screenshots, benchmarks); null resumes governing from level 0. Non-finite levels are ignored. */
  force(level: number | null): void;
  /** Start afresh at full quality (a new course): forget the learned cadence, the trial wait and the window. */
  restart(): void;
  /** Call `draw` once at every level other than the current one, then put the current level back. Decisions are untouched. */
  rehearse(draw: (level: number) => void): void;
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
  const move = (level: number) => {
    const target = clampLevel(level);
    if (target > applied) for (let i = applied; i < target; i++) steps[i]!.apply(true);
    else for (let i = applied - 1; i >= target; i--) steps[i]!.apply(false);
    applied = target;
  };
  const apply = (level: number) => {
    if (clampLevel(level) === applied) return;
    move(level); changes++;
  };
  const reset = () => { state = initialGovernorState(tuning); last = NaN; };

  const governor: FrameGovernor = {
    frame(now) {
      if (!enabled || forced !== null || !Number.isFinite(now)) { last = NaN; return; }
      if (!Number.isFinite(last) || now - last > tuning.gapMs || now < last) {
        if (Number.isFinite(last) && now > last) {
          // A pause: cut it out of the clock, and start the runs of slow and good windows again.
          paused += now - last;
          state = { ...state, slow: 0, slowSum: 0, goodSince: null, trial: state.trial && { ...state.trial, slow: 0 } };
          if (now - last > tuning.sessionGapMs) state = { ...state, backoff: tuning.backoffMs, nextTrialAt: -Infinity };
        }
        last = now; restartWindow(now); return;
      }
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
      if (next === enabled && forced === null) return;
      enabled = next; forced = null;
      reset(); apply(0);
    },
    force(level) {
      if (level !== null && !Number.isFinite(level)) return;
      forced = level === null ? null : clampLevel(level);
      reset(); apply(forced ?? 0);
    },
    restart() {
      reset();
      if (forced === null) apply(0);
    },
    rehearse(draw) {
      const keep = applied;
      try {
        for (let level = 0; level <= steps.length; level++) if (level !== keep) { move(level); draw(level); }
      } finally {
        move(keep);
        // The rehearsal's time is not a drawn-frame interval.
        last = NaN;
      }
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

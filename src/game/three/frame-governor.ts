/**
 * Frame-time governor for the race picture (its levels: race-governor.ts).
 *
 * It watches the intervals between drawn race frames: performance.now() at
 * each world draw, not GPU timer queries. While they stay over budget it steps
 * the picture down one prepared level at a time, in the order that changes the
 * look least. With headroom it sits at level 0, which is exactly the picture
 * without the governor. Every level is a uniform or a swap to a render target
 * made before the race, so a step compiles no shader and allocates nothing.
 *
 * The rules (all in `governWindow`, a pure function):
 * - A window (about a second of drawn frames) is slow when its mean interval is
 *   over budget × 1.1 (under 54.5 fps against the game's 60), good when it is
 *   within budget × 1.04. Two slow windows in a row step down one level; at
 *   least `holdMs` passes between any two changes.
 * - After `upAfterMs` of good windows it tries the level above. Two slow
 *   windows within `trialMs` roll the trial back, and the wait before the next
 *   trial doubles (up to `backoffMaxMs`); a long pause (a menu, a course load)
 *   resets that wait.
 * - If the descent reaches the last level without cutting the mean interval by
 *   `minGain`, the cadence is set by something the levels cannot change (a 50 Hz
 *   display, the browser's battery saver, a busy main thread): it returns to
 *   level 0 and takes that cadence as its budget until frames come back.
 * - An interval longer than `gapMs` (a pause, a hidden tab, loading) restarts
 *   the window without counting.
 *
 * Off: ?governor=off for one visit, or setFrameGovernorEnabled(false), which
 * saves the choice under FRAME_GOVERNOR_KEY (a Settings row can call it).
 * Automated browsers start with it off (getFrameGovernorEnabled).
 */

export const FRAME_GOVERNOR_KEY = 'sora-cars:frame-governor:v1';

export interface GovernorTuning {
  /** Drawn-frame budget: the game draws at most 60 frames a second. */
  readonly budgetMs: number;
  /** Length of one judged window of drawn frames. */
  readonly windowMs: number;
  /** Fewest intervals a window needs to be judged. */
  readonly minFrames: number;
  /** A longer interval is a pause: the window restarts without counting it. */
  readonly gapMs: number;
  /** A pause this long starts a new session: the trial wait resets. */
  readonly sessionGapMs: number;
  /** Slow: mean interval over budget × slowRatio. */
  readonly slowRatio: number;
  /** Good: mean interval within budget × goodRatio. */
  readonly goodRatio: number;
  /** Consecutive slow windows before a step down; also rolls back a trial. */
  readonly downWindows: number;
  /** Least time between two level changes. */
  readonly holdMs: number;
  /** Sustained good time before trying the level above. */
  readonly upAfterMs: number;
  /** How long a step up stays on trial. */
  readonly trialMs: number;
  readonly backoffMs: number;
  readonly backoffMaxMs: number;
  /** A full descent that cuts the mean interval by less than this fraction bought nothing. */
  readonly minGain: number;
}

export const GOVERNOR_TUNING: GovernorTuning = {
  budgetMs: 1000 / 60, windowMs: 1000, minFrames: 10, gapMs: 250, sessionGapMs: 2000,
  slowRatio: 1.1, goodRatio: 1.04, downWindows: 2, holdMs: 3000, upAfterMs: 10000, trialMs: 3000,
  backoffMs: 10000, backoffMaxMs: 160000, minGain: 0.05,
};

export interface GovernorWindow {
  /** End of the window (ms, the same clock as the frames). */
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
  /** A step up on trial: the level to return to and how many slow windows it has had. */
  readonly trial: { readonly from: number; readonly at: number; readonly slow: number } | null;
  readonly backoff: number;
  readonly nextTrialAt: number;
  /** The mean interval that started a descent from level 0, while it is unproven. */
  readonly descentFrom: number | null;
  /** A learned cadence the levels cannot beat (0: none). */
  readonly capMs: number;
  readonly reason: string;
}

export function initialGovernorState(tuning: GovernorTuning = GOVERNOR_TUNING): GovernorState {
  return { level: 0, slow: 0, slowSum: 0, goodSince: null, changedAt: -Infinity, trial: null, backoff: tuning.backoffMs,
    nextTrialAt: -Infinity, descentFrom: null, capMs: 0, reason: 'start' };
}

/** One judged window: the next state. `levels` is the number of levels below full quality. */
export function governWindow(state: GovernorState, window: GovernorWindow, levels: number,
  tuning: GovernorTuning = GOVERNOR_TUNING): GovernorState {
  if (!(window.frames >= tuning.minFrames) || !Number.isFinite(window.mean)) return state;
  const budget = Math.max(tuning.budgetMs, state.capMs);
  const slow = window.mean > budget * tuning.slowRatio;
  const good = window.mean <= budget * tuning.goodRatio;
  const at = window.at;
  const change = (level: number, reason: string, extra: Partial<GovernorState> = {}): GovernorState =>
    ({ ...state, level, slow: 0, slowSum: 0, goodSince: null, changedAt: at, trial: null, reason, ...extra });

  if (state.trial) {
    if (slow) {
      const trialSlow = state.trial.slow + 1;
      if (trialSlow >= tuning.downWindows) {
        const backoff = Math.min(state.backoff * 2, tuning.backoffMaxMs);
        return change(state.trial.from, 'trial rolled back', { backoff, nextTrialAt: at + backoff });
      }
      return { ...state, trial: { ...state.trial, slow: trialSlow } };
    }
    if (at - state.trial.at >= tuning.trialMs) return { ...state, trial: null, goodSince: good ? at : null, reason: 'trial kept' };
    return state;
  }

  if (slow) {
    const run = state.slow + 1, sum = state.slowSum + window.mean;
    const held = at - state.changedAt >= tuning.holdMs;
    // Every level is on and the frames are no faster than when the descent began.
    if (state.descentFrom !== null && state.level >= levels && held && window.mean >= state.descentFrom * (1 - tuning.minGain))
      return change(0, 'levels do not help', { capMs: state.descentFrom, descentFrom: null });
    if (run >= tuning.downWindows && held && state.level < levels) {
      return change(state.level + 1, 'slow', { descentFrom: state.level === 0 ? sum / run : state.descentFrom });
    }
    return { ...state, slow: run, slowSum: sum, goodSince: null };
  }

  let next: GovernorState = { ...state, slow: 0, slowSum: 0, descentFrom: null };
  if (state.capMs > 0 && window.mean <= tuning.budgetMs * tuning.goodRatio) next = { ...next, capMs: 0 };
  if (!good) return { ...next, goodSince: null };
  const since = state.goodSince ?? at - tuning.windowMs;
  if (state.level > 0 && at - since >= tuning.upAfterMs && at >= state.nextTrialAt && at - state.changedAt >= tuning.holdMs) {
    return { ...change(state.level - 1, 'trying the level above'), descentFrom: null, capMs: next.capMs,
      trial: { from: state.level, at, slow: 0 } };
  }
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
  setEnabled(enabled: boolean): void;
  /** Hold a level (screenshots, benchmarks); null resumes governing from level 0. */
  force(level: number | null): void;
  state(): GovernorSnapshot;
}

export function createFrameGovernor(steps: readonly GovernorStep[], options: { enabled?: boolean; tuning?: GovernorTuning } = {}): FrameGovernor {
  const tuning = options.tuning ?? GOVERNOR_TUNING;
  let enabled = options.enabled ?? true;
  let forced: number | null = null;
  let state = initialGovernorState(tuning);
  let applied = 0, changes = 0;
  let last = NaN, windowStart = NaN, windowSum = 0, windowFrames = 0;
  let lastWindow: GovernorWindow | null = null;

  const restartWindow = (now: number) => { windowStart = now; windowSum = 0; windowFrames = 0; };
  const apply = (level: number) => {
    const target = Math.max(0, Math.min(steps.length, Math.round(level)));
    if (target === applied) return;
    // Steps are cumulative: level n takes the first n. Restore in reverse order.
    if (target > applied) for (let i = applied; i < target; i++) steps[i]!.apply(true);
    else for (let i = applied - 1; i >= target; i--) steps[i]!.apply(false);
    applied = target; changes++;
  };

  const governor: FrameGovernor = {
    frame(now) {
      if (!enabled || forced !== null || !Number.isFinite(now)) { last = now; return; }
      if (!Number.isFinite(last) || now - last > tuning.gapMs || now < last) {
        if (Number.isFinite(last) && now - last > tuning.sessionGapMs)
          state = { ...state, backoff: tuning.backoffMs, nextTrialAt: -Infinity };
        last = now; restartWindow(now); return;
      }
      windowSum += now - last; windowFrames++; last = now;
      if (now - windowStart < tuning.windowMs) return;
      lastWindow = { at: now, frames: windowFrames, mean: windowSum / windowFrames };
      state = governWindow(state, lastWindow, steps.length, tuning);
      restartWindow(now);
      apply(state.level);
    },
    get level() { return applied; },
    get enabled() { return enabled; },
    setEnabled(next) {
      enabled = next;
      if (!next) { state = initialGovernorState(tuning); if (forced === null) apply(0); }
      last = NaN;
    },
    force(level) {
      forced = level === null ? null : Math.max(0, Math.min(steps.length, Math.round(level)));
      state = initialGovernorState(tuning);
      apply(forced ?? 0); last = NaN;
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
  for (const listener of listeners) listener(enabled);
}

/** Follow later preference changes; returns the unsubscribe function. */
export function onFrameGovernorPreference(listener: (enabled: boolean) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

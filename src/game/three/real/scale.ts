/**
 * The real picture's dynamic-resolution controller (pure, tested): picks the world's linear scale from a ladder of
 * steps so the frame fits its budget. It works from GPU milliseconds when the browser has a GPU timer, and from frame
 * intervals otherwise (Safari: no `EXT_disjoint_timer_query_webgl2`). The output canvas and the cars' art grid never
 * change with it: only the world target's viewport does.
 *
 * - Down: when the smoothed cost stays above the budget for `downFrames` frames, one step down at once. After any
 *   change the controller waits `downFrames` frames (the old scale's queued cost) before judging again.
 * - Up (GPU timer): when the cost predicted at the next step up (cost x (next/current)^2 for the world share) stays
 *   under `upHeadroom` x budget for `upFrames` frames.
 * - Up (frame intervals only, which a vsync-locked display cannot show headroom in): after `upFrames` frames on
 *   budget, probe one step up; a probe that drops frames goes back and doubles the wait before the next probe.
 */
export interface ScaleOptions {
  /** Linear scales, largest first. */
  steps: readonly number[];
  /** Frame budget in ms (16.67 at 60 Hz). */
  budgetMs: number;
  /** Share of the frame's GPU time that scales with the world's pixel count. */
  worldShare: number;
  downFrames: number;
  upFrames: number;
  upHeadroom: number;
}

export const DEFAULT_SCALE_OPTIONS: ScaleOptions = {
  steps: [1, 0.9, 0.8, 0.7, 0.6, 0.5], budgetMs: 1000 / 60, worldShare: 0.75, downFrames: 12, upFrames: 120, upHeadroom: 0.82,
};

export interface ScaleController {
  /** The current linear scale. */
  readonly scale: number;
  /** Feeds one frame: its interval in ms and, when a timer exists, its GPU ms (null otherwise). Returns the scale. */
  update(frameMs: number, gpuMs: number | null): number;
  /** Starts again at the top step (a cut, a new course, a resize). */
  reset(): void;
}

export function createScaleController(options: Partial<ScaleOptions> = {}): ScaleController {
  const o: ScaleOptions = { ...DEFAULT_SCALE_OPTIONS, ...options };
  let index = 0, over = 0, under = 0, smoothed = -1, probing = false, probeWait = o.upFrames, cooldown = 0;
  // After a change the next frames still carry the old scale's cost (queued GPU work, smoothing): wait them out.
  const changed = (next: number) => { index = next; over = 0; under = 0; smoothed = -1; cooldown = o.downFrames; };
  const controller = {
    get scale() { return o.steps[index]!; },
    update(frameMs: number, gpuMs: number | null) {
      const cost = gpuMs !== null && Number.isFinite(gpuMs) ? gpuMs : frameMs;
      if (!Number.isFinite(cost) || cost <= 0) return o.steps[index]!;
      // Smooth GPU time (noisy per frame); frame intervals are already quantized by vsync.
      if (cooldown > 0) { cooldown--; return o.steps[index]!; }
      smoothed = smoothed < 0 ? cost : smoothed + (cost - smoothed) * (gpuMs !== null ? 0.15 : 0.35);
      if (smoothed > o.budgetMs * 1.04) { over++; under = 0; } else { over = 0; under++; }
      if (over >= o.downFrames && index < o.steps.length - 1) {
        if (probing) { probeWait = Math.min(probeWait * 2, 3600); probing = false; }
        changed(index + 1);
        return o.steps[index]!;
      }
      if (index > 0) {
        const current = o.steps[index]!, next = o.steps[index - 1]!;
        if (gpuMs !== null) {
          const predicted = smoothed * (1 - o.worldShare + o.worldShare * (next / current) ** 2);
          if (predicted < o.budgetMs * o.upHeadroom && under >= o.upFrames) changed(index - 1);
        } else if (under >= probeWait) {
          changed(index - 1); probing = true;
        } else if (probing && under >= o.downFrames * 4) probing = false;
      }
      return o.steps[index]!;
    },
    reset() { changed(0); cooldown = 0; probing = false; probeWait = o.upFrames; },
  };
  return controller;
}

/**
 * Halton(2, 3) sub-pixel jitter, centred (-.5..+.5 pixel), for frame `index` of an `length`-sample cycle (tests and
 * the optional temporal filter).
 */
export function haltonJitter(index: number, length = 8): [number, number] {
  const i = (index % length) + 1;
  const halton = (n: number, base: number) => { let f = 1, r = 0; while (n > 0) { f /= base; r += f * (n % base); n = Math.floor(n / base); } return r; };
  return [halton(i, 2) - 0.5, halton(i, 3) - 0.5];
}

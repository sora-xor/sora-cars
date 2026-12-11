/**
 * The real picture's dynamic-resolution controller (pure, tested): picks the world's linear scale from a ladder of
 * steps so the frame fits its budget. It works from GPU milliseconds when the browser has a GPU timer, and from frame
 * intervals otherwise (Safari: no `EXT_disjoint_timer_query_webgl2`). The output canvas and the cars' art grid never
 * change with it: only the world target's viewport does.
 *
 * - Down: when the smoothed cost stays above the budget for `downFrames` frames, one step down at once. After any
 *   change the controller waits `downFrames` frames (the old scale's queued cost) before judging again.
 * - Up (GPU timer): when the cost predicted at the next step up (cost x costs[next] / costs[current]; by default
 *   from the scales and the world's share) stays under `upHeadroom` x budget for `upFrames` frames running.
 * - Up (frame intervals only, which a vsync-locked display cannot show headroom in): after `upFrames` frames on
 *   budget, probe one step up; a probe that drops frames goes back and doubles the wait before the next probe.
 * - An ineffective step (round 27 sixth pass): when the controller would step down again, the step it took last is judged
 *   first: if it lowered the cost (the mean of the frames over budget that led to each step down: the smoothed cost lags
 *   a rising load) by less than half its predicted saving (the costs' ratio), it goes back up and holds that rung for
 *   `holdFrames` frames, then may try again, the hold doubling each time (to a minute). A frame bound by the CPU
 *   (Irohazaka on the M1 Ultra: 20 ms frames whatever the world's resolution) keeps its resolution. Steps predicted to
 *   save under MIN_JUDGED of the cost (rung 1, the parked cars and half the leaves: CPU savings a GPU timer cannot see)
 *   are never judged.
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
  /**
   * Relative GPU cost of each step (same length as `steps`), for the GPU-timer step-up prediction when a step changes
   * more than the world's scale (the quality ladder's last rungs). Default: from the scales and `worldShare`.
   */
  costs?: readonly number[];
  /** Frames an ineffective step's rung is held before the step is tried again (doubling each time, to 3600). */
  holdFrames: number;
}

export const DEFAULT_SCALE_OPTIONS: ScaleOptions = {
  steps: [1, 0.9, 0.8, 0.7, 0.6, 0.5], budgetMs: 1000 / 60, worldShare: 0.75, downFrames: 12, upFrames: 120, upHeadroom: 0.82,
  holdFrames: 600,
};

export interface ScaleController {
  /** The current linear scale. */
  readonly scale: number;
  /** The current step's index in `steps` (the quality ladder's rung). */
  readonly index: number;
  /**
   * Feeds one frame: its interval in ms and, when a timer exists, its GPU ms (null otherwise; one longer than the
   * interval counts as none). Returns the scale.
   */
  update(frameMs: number, gpuMs: number | null): number;
  /** Starts again at the top step (the real pass: a scene preparation, a new output size; a cut keeps the step). */
  reset(): void;
}

/** How far a GPU time may exceed its frame's interval and still count as the GPU's (ms): the intervals' jitter. */
const TIMER_SLACK_MS = 1;
/** The least predicted saving (a share of the cost) for which a step is judged; an ineffective step's share of it. */
const MIN_JUDGED = 0.06, EFFECTIVE = 0.5;

export function createScaleController(options: Partial<ScaleOptions> = {}): ScaleController {
  const o: ScaleOptions = { ...DEFAULT_SCALE_OPTIONS, ...options };
  let index = 0, over = 0, under = 0, headroom = 0, smoothed = -1, probing = false, probeWait = o.upFrames, cooldown = 0;
  // The last step down (from rung `stepFrom`, its smoothed cost then) until judged; a held rung, frames left, the next hold.
  let stepFrom = -1, stepBefore = 0, floor = -1, holdLeft = 0, holdWait = o.holdFrames;
  // The sum of the raw costs over the current run of frames over budget (its mean judges a step: the smoothed cost lags
  // a load that rises).
  let overSum = 0;
  // After a change the next frames still carry the old scale's cost (queued GPU work, smoothing): wait them out.
  const changed = (next: number) => { index = next; over = 0; under = 0; headroom = 0; smoothed = -1; cooldown = o.downFrames; overSum = 0; };
  const costOf = (i: number) => o.costs?.[i] ?? 1 - o.worldShare + o.worldShare * o.steps[i]! ** 2;
  const controller = {
    get scale() { return o.steps[index]!; },
    get index() { return index; },
    update(frameMs: number, rawGpuMs: number | null) {
      // A GPU time longer than its frame's interval (rAF jitter allowed) is not the GPU's work: a GPU cannot finish more
      // than an interval's work per interval for long. The interval decides then (round 27 fifth pass, M1 Ultra: ANGLE
      // Metal's timer read 14-28 ms for frames that drew back to back in 6-11 ms and held 60 Hz).
      const gpuMs = rawGpuMs !== null && frameMs > 0 && rawGpuMs > frameMs + TIMER_SLACK_MS ? null : rawGpuMs;
      const cost = gpuMs !== null && Number.isFinite(gpuMs) ? gpuMs : frameMs;
      if (!Number.isFinite(cost) || cost <= 0) return o.steps[index]!;
      if (holdLeft > 0) holdLeft--;
      // Smooth GPU time (noisy per frame); frame intervals are already quantized by vsync.
      if (cooldown > 0) { cooldown--; return o.steps[index]!; }
      smoothed = smoothed < 0 ? cost : smoothed + (cost - smoothed) * (gpuMs !== null ? 0.15 : 0.35);
      if (smoothed > o.budgetMs * 1.04) { over++; overSum += cost; under = 0; } else { over = 0; overSum = 0; under++; }
      if (over >= o.downFrames && index < o.steps.length - 1) {
        // Still over budget after a step down: was that step worth its loss? (see the header)
        if (stepFrom === index - 1) {
          const predicted = stepBefore * (1 - costOf(index) / costOf(stepFrom));
          if (predicted >= stepBefore * MIN_JUDGED && stepBefore - overSum / over < predicted * EFFECTIVE) {
            floor = stepFrom; holdLeft = holdWait; holdWait = Math.min(holdWait * 2, 3600);
            changed(stepFrom); stepFrom = -1;
            return o.steps[index]!;
          }
        }
        if (holdLeft > 0 && index >= floor) return o.steps[index]!;
        if (probing) { probeWait = Math.min(probeWait * 2, 3600); probing = false; }
        stepFrom = index; stepBefore = overSum / over;
        changed(index + 1);
        return o.steps[index]!;
      }
      // A probe that holds its rung this long succeeded, at full quality too (review 3 #7: left open at rung zero, the
      // next independent slowdown counted it as failed and doubled the wait, 132 frames growing to 3,612).
      if (probing && under >= o.downFrames * 4) probing = false;
      if (index > 0) {
        if (gpuMs !== null) {
          // Consecutive frames whose predicted cost one rung up fits (a lagging average after a load rise cannot climb).
          const predicted = smoothed * costOf(index - 1) / costOf(index);
          headroom = predicted < o.budgetMs * o.upHeadroom ? headroom + 1 : 0;
          if (headroom >= o.upFrames) { changed(index - 1); stepFrom = -1; }
        } else if (under >= probeWait) {
          changed(index - 1); probing = true; stepFrom = -1;
        }
      }
      return o.steps[index]!;
    },
    reset() {
      changed(0); cooldown = 0; probing = false; probeWait = o.upFrames;
      stepFrom = -1; floor = -1; holdLeft = 0; holdWait = o.holdFrames;
    },
  };
  return controller;
}

/**
 * The real picture's quality ladder (used while `pipeline.scale` is 0). Rung 0 is the full frame; each rung keeps what
 * the one before dropped and drops more:
 *
 * 1. CPU first (round 27 sixth pass: on the M1 Ultra the frames are bound by the CPU, 7-10 ms of main thread a frame,
 *    and the GPU is idle much of it): the parked cars (`parked: false`, parked-spots.ts setParkedRung; CARS: their CPU,
 *    0.3-0.6 ms for six before the sixth pass's cut, within the perf tool's noise on the GPU since they draw as scenery
 *    cells) and half the leaves (`leaves: false`: NATURE's road and air leaves, nature-litter.ts, which halved them with
 *    the pockets until NATURE moves them here).
 * 2. The two small GPU effects, still at full scale: the ambient occlusion (FRAME, real/ao.ts: its estimate in the trace
 *    pass and the world's lookups) and the soaked film's pockets (ROAD, real/road-glsl.ts, ground-detail.ts
 *    setRealGroundRung: the materials and the reflection rays alike).
 * 3-7. The world's linear scale (of the ~1080p-capped world): .9, .8, .7, .6, .5, with fewer reflection march steps from
 *    rung 4 (28, 24, 20, 16, 12).
 * 8. The reflections off (the materials keep their environment specular).
 *
 * Before the sixth pass the occlusion went first with the parked cars and the pockets alone at rung 2. The controller
 * takes a step back up when it saves less than half what `rungCost` predicts (createScaleController: an ineffective
 * step), so a frame bound by the CPU stops at the CPU rungs.
 */
export interface QualityRung {
  readonly scale: number; readonly ssrSteps: number; readonly ao: boolean; readonly pockets?: false; readonly parked?: false;
  readonly leaves?: false;
}

const CPU_RUNG = { parked: false, leaves: false } as const, GPU_RUNG = { ao: false, pockets: false, ...CPU_RUNG } as const;
export const QUALITY_LADDER: readonly QualityRung[] = [
  { scale: 1, ssrSteps: 28, ao: true }, { scale: 1, ssrSteps: 28, ao: true, ...CPU_RUNG },
  { scale: 1, ssrSteps: 28, ...GPU_RUNG }, { scale: 0.9, ssrSteps: 28, ...GPU_RUNG },
  { scale: 0.8, ssrSteps: 24, ...GPU_RUNG }, { scale: 0.7, ssrSteps: 20, ...GPU_RUNG }, { scale: 0.6, ssrSteps: 16, ...GPU_RUNG },
  { scale: 0.5, ssrSteps: 12, ...GPU_RUNG }, { scale: 0.5, ssrSteps: 0, ...GPU_RUNG },
];

/**
 * The quality ladder's rung the real pass is on (pass.ts sets it each frame), for the leads whose costs a rung drops
 * without a hook of their own (NATURE's leaves: `realQualityRung.current.leaves === false`).
 */
export const realQualityRung: { current: QualityRung } = { current: QUALITY_LADDER[0]! };

/**
 * A rung's cost relative to the full frame (1): `world` share scales with the world's pixels, `reflections` share with
 * the march steps (a third of it, trace buffer and blur, fixed while reflections are on), `ao` is the occlusion's share
 * (its estimate in the trace pass and the world's lookups), `pockets` the soaked film's, `parked` and `leaves` the CPU
 * the parked cars and half the leaves take (sixth pass); the rest is fixed.
 */
export function rungCost(rung: QualityRung, shares: { world: number; reflections: number; ao?: number; pockets?: number; parked?: number; leaves?: number }
  = { world: 0.6, reflections: 0.15, ao: 0.04, pockets: 0.03, parked: 0.03, leaves: 0.02 }): number {
  const reflections = rung.ssrSteps > 0 ? shares.reflections * (1 / 3 + (2 / 3) * rung.ssrSteps / QUALITY_LADDER[0]!.ssrSteps) : 0;
  const ao = shares.ao ?? 0;
  return (1 - shares.world - shares.reflections + shares.world * rung.scale ** 2 + reflections + (rung.ao ? ao : 0) - (rung.pockets === false ? shares.pockets ?? 0 : 0)
    - (rung.parked === false ? shares.parked ?? 0 : 0) - (rung.leaves === false ? shares.leaves ?? 0 : 0)) / (1 + ao);
}

function halton(n: number, base: number): number { let f = 1, r = 0; while (n > 0) { f /= base; r += f * (n % base); n = Math.floor(n / base); } return r; }

/**
 * Halton(2, 3) sub-pixel jitter, centred (-.5..+.5 pixel), for frame `index` of an `length`-sample cycle (tests and
 * the optional temporal filter).
 */
export function haltonJitter(index: number, length = 8, out: [number, number] = [0, 0]): [number, number] {
  const i = (index % length) + 1;
  out[0] = halton(i, 2) - 0.5; out[1] = halton(i, 3) - 0.5;
  return out;
}

/** Test hook for scripts/measure-input-latency.mjs. When a page defines `window.__soraInputProbe` as an array before the
 * game loads, the game loop appends each animation frame (`f`, its rAF time), each simulated tick of a local race (`t`:
 * the tick, the player's control bits and progress) and each drawn player pose (`d`: the progress and heading drawn).
 * Play never defines it, so this costs one property read per call. */
export function probe(record: Record<string, number | string>): void {
  const sink = (globalThis as { __soraInputProbe?: unknown[] }).__soraInputProbe;
  if (sink) sink.push(record);
}

/** Full-course browser benchmark. Other probes still supply real keys.
 * The caller limits AI driving to local, non-story practice. */
export function practiceProbeSeed(): number | undefined {
  const sink = (globalThis as { __soraInputProbe?: { practiceSeed?: number } }).__soraInputProbe;
  const seed = sink?.practiceSeed;
  return seed !== undefined && Number.isSafeInteger(seed) && navigator.webdriver ? seed : undefined;
}

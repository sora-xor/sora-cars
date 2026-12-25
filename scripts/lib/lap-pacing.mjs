// rAF timestamps are quantised. Count a lost refresh at the midpoint
// between one and two 60 Hz intervals, matching test-live-cadence.
// CPU samples include any time blocked on submission. The remainder
// can include browser, GPU and OS delays and isn't a GPU timing.
export function lapPacing(frames) {
  const budget = 1000/60;
  const durations = [];
  let overBudget = 0, lateAfterShort = 0, missed = 0, long = 0, start = 0;
  let longest = 0, first = 0, last = 0, worst = null;
  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i], b = frames[i+1];
    const interval = b.at - a.at, callback = a.sampledAt - a.callbackStart;
    durations.push(callback);
    if (callback > budget) overBudget++;
    if (interval >= 49.9) long++;
    if (interval > 25) {
      missed++;
      if (callback <= budget) lateAfterShort++;
      start = i + 1;
    }
    const smooth = b.at - frames[start].at;
    if (smooth > longest) { longest = smooth; first = start; last = i + 1; }
    if (!worst || interval > worst.interval) {
      worst = {interval, callback, wait: b.callbackStart-a.sampledAt, metres: a.p/1000};
    }
  }
  if (!worst) throw new RangeError('At least two drawn frames required');
  durations.sort((a,b)=>a-b);
  const rounded = ms => Math.round(ms*100)/100;
  const at = p => rounded(durations[Math.ceil(durations.length*p)-1]);
  return {
    medianCallbackMs: at(.5), p95CallbackMs: at(.95), overBudget,
    missed, lateAfterShort, long,
    longestCleanMs: rounded(longest), fromMetres: Math.round(frames[first].p/1000),
    toMetres: Math.round(frames[last].p/1000),
    worst: {atMetres: Math.round(worst.metres), intervalMs: rounded(worst.interval),
      callbackMs: rounded(worst.callback), waitMs: rounded(worst.wait)},
  };
}

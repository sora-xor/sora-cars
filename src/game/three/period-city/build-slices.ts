/** Synchronous entry point for building one complete site. Streaming feeds
 * the same generator to the street budget, preserving the builder's state,
 * random sequence and triangle order across frames. */
export function buildWhole<Args extends unknown[]>(build: (...args: Args) => Generator<void, void>) {
  return (...args: Args): void => {
    const steps = build(...args);
    while (!steps.next().done) continue;
  };
}

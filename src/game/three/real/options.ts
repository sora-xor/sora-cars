/**
 * Live switches of the real picture (photorealistic world, pixel-art cars), one group per area.
 *
 * Each area keeps its own defaults in its own module and registers them here, so the areas never edit the same
 * lines. In the browser `window.__soraReal.configure('road', { wetGloss: 0 })` changes a value live (captures use it
 * for before | after frames of one page load), `window.__soraReal.options()` reads every group and
 * `window.__soraReal.defaults()` the registered defaults.
 */
export type RealArea = 'pipeline' | 'cars' | 'road' | 'city' | 'light' | 'nature';
export type RealValues = Record<string, number>;

interface Group { values: RealValues; defaults: RealValues; changed: Array<(values: RealValues) => void> }
const groups = new Map<RealArea, Group>();

/**
 * Registers an area's switches and returns the live object: read its fields each frame (or pass `changed` to be told).
 * A second registration of the same area adds its defaults to the same object.
 */
export function realOptions<T extends RealValues>(area: RealArea, defaults: T, changed?: (values: T) => void): T {
  let group = groups.get(area);
  if (!group) groups.set(area, group = { values: {}, defaults: {}, changed: [] });
  for (const [key, value] of Object.entries(defaults)) {
    if (key in group.defaults) throw new Error(`Real picture option ${area}.${key} is registered twice`);
    group.defaults[key] = value;
    group.values[key] = value;
  }
  if (changed) group.changed.push(changed as (values: RealValues) => void);
  return group.values as T;
}

/** Sets live values of one area. Unknown keys and non-finite values are rejected, so a typo never passes silently. */
export function configureReal(area: RealArea, values: Readonly<Partial<RealValues>>): void {
  const group = groups.get(area);
  if (!group) throw new Error(`Real picture area ${area} has no options`);
  const entries = Object.entries(values);
  for (const [key, value] of entries) {
    if (!(key in group.defaults)) throw new Error(`Unknown real picture option ${area}.${key}`);
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`Real picture option ${area}.${key} needs a finite number`);
  }
  for (const [key, value] of entries) group.values[key] = value as number;
  for (const changed of group.changed) changed(group.values);
}

/** Every area's live values (copies). */
export function realOptionValues(): Record<string, RealValues> {
  return Object.fromEntries([...groups].map(([area, group]) => [area, { ...group.values }]));
}

/** Every area's registered defaults (copies). */
export function realOptionDefaults(): Record<string, RealValues> {
  return Object.fromEntries([...groups].map(([area, group]) => [area, { ...group.defaults }]));
}

/** Puts every area, or one, back on its defaults. */
export function resetReal(area?: RealArea): void {
  for (const [name, group] of groups) {
    if (area && name !== area) continue;
    Object.assign(group.values, group.defaults);
    for (const changed of group.changed) changed(group.values);
  }
}

declare global {
  interface Window {
    __soraReal?: {
      configure: typeof configureReal;
      options: typeof realOptionValues;
      defaults: typeof realOptionDefaults;
      reset: typeof resetReal;
    };
  }
}

if (typeof window !== 'undefined') {
  window.__soraReal = { configure: configureReal, options: realOptionValues, defaults: realOptionDefaults, reset: resetReal };
}

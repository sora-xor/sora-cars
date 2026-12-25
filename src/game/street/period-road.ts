import { streetHalfWidthMm } from '../road-sections';
import type { StreetObject } from './objects';
import { streetSampleIndexAtPosition, type CompiledStreetTrack } from './track';

// Local driving geometry is derived once. The native graph, the bundle hash
// and earlier replays all refer to the untouched catalog.
const tracks = new WeakMap<CompiledStreetTrack, CompiledStreetTrack>();
export function periodStreetTrack(track: CompiledStreetTrack): CompiledStreetTrack {
  const cached = tracks.get(track);
  if (cached) return cached;
  const samples = track.samples.map(s => {
    const halfWidthMm = streetHalfWidthMm(track.id, s.progressMm, s.halfWidthMm);
    return halfWidthMm === s.halfWidthMm ? s : Object.freeze({ ...s, halfWidthMm });
  });
  const road = Object.freeze({ ...track, samples: Object.freeze(samples) });
  tracks.set(track, road);
  return road;
}

/** v2 uses native widths, v3 adds reconstructed widths and v4 removes the
 * in-lane tree obstacles. Each recording keeps its own prop indices. */
export type StreetDriveRevision = 2 | 3 | 4;
export const CURRENT_STREET_REVISION = 4;
const placements = new WeakMap<CompiledStreetTrack, WeakMap<readonly StreetObject[], {
  readonly 3: readonly StreetObject[]; readonly 4: readonly StreetObject[];
}>>();
/** Shared by physics, contact feedback and drawing. Old planters were deliberately
 * placed inside the carriageway by the native obstacle compiler. Omit them from
 * new grids entirely. Roadside vegetation belongs to the scenery planner. */
export function periodStreetObjects(track: CompiledStreetTrack, objects: readonly StreetObject[], revision: StreetDriveRevision = CURRENT_STREET_REVISION): readonly StreetObject[] {
  if (revision === 2) return objects;
  let byObjects = placements.get(track);
  if (!byObjects) placements.set(track, byObjects = new WeakMap());
  const existing = byObjects.get(objects);
  if (existing) return existing[revision];
  const road = periodStreetTrack(track);
  const result = Object.freeze(objects.map(o => {
    const start = streetSampleIndexAtPosition(track, o.progressMm - o.halfLengthMm);
    const end = Math.min(track.samples.length - 1, streetSampleIndexAtPosition(track, o.progressMm + o.halfLengthMm) + 1);
    let before = Infinity, after = Infinity;
    for (let i = start; i <= end; i++) {
      before = Math.min(before, track.samples[i]!.halfWidthMm);
      after = Math.min(after, road.samples[i]!.halfWidthMm);
    }
    if (before === after) return o;
    const offset = o.kind === 'oil' ? Math.abs(o.lateralMm) : Math.abs(o.lateralMm) + after - before;
    const lateralMm = Math.sign(o.lateralMm) * Math.max(0, Math.min(offset, after - o.halfWidthMm));
    return Object.freeze({ ...o, lateralMm });
  }));
  const versions = { 3: result, 4: Object.freeze(result.filter(o => o.kind !== 'tree_planter')) };
  byObjects.set(objects, versions);
  return versions[revision];
}

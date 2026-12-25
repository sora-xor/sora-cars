import { arcadeEnvironmentAt, type TrackEnvironment } from '../environment';
import { roadSection } from '../road-sections';
import { CURRENT_STREET_REVISION, periodStreetObjects, type StreetDriveRevision } from '../street/period-road';
import type { StreetObject } from '../street/objects';
import type { CompiledStreetTrack } from '../street/track';
import { STOCK_TUNE, type CarTune } from '../tuned-engine';
import { SHINKO_1986, type ArcadeRoadRevision } from '../arcade-geography';
import { arcadeDriveCourse, sampleCourse, streetDriveCourse, type DriveCourse } from './course';
import type { ContactVersion } from './impact';
import { DriveRace, type DriveProp } from './race';
import { vehicleSpec } from './vehicle';

/** Grid rows clear the 3.9 m collision boxes by 1.6 m. */
const ROW = 5.5;

function grid(course: DriveCourse, count: number, column: number): { s: number; d: number }[] {
  // A street sprint has no road behind its start, so its grid sits just past the line; an Arcade road's lead-in
  // leaves room for the grid behind it, as on a circuit.
  const behind = course.topology === 'circuit' || course.stations[0]! <= -Math.ceil(count / 2) * ROW;
  const front = behind ? -0.001 : (Math.ceil(count / 2) - 1) * ROW + 0.5;
  if (course.periodWidths) {
    const start = roadSection(course.id, 0, sampleCourse(course, 0).halfWidth, course.roadRevision);
    if (start.lanes > 1) column = start.inner + start.pitch / 2;
  }
  const half = Math.min(column, Math.max(0.85, sampleCourse(course, Math.max(0, front)).halfWidth - 1.05));
  return Array.from({ length: count }, (_, slot) => ({ s: front - Math.floor(slot / 2) * ROW, d: slot % 2 ? half : -half }));
}

const arcadeCourses = new Map<string, DriveCourse>();
/** An untagged recording and native RaceV1 both use the original road table. */
export function arcadeCourse(trackId: number, roadRevision?: ArcadeRoadRevision, periodWidths?: true): DriveCourse {
  const key = `${trackId}:${roadRevision ?? ''}:${periodWidths ?? ''}`;
  let course = arcadeCourses.get(key);
  if (!course) arcadeCourses.set(key, course = arcadeDriveCourse(trackId, roadRevision, periodWidths));
  return course;
}
/** All new local grids use one road. A tune or story chapter only changes the field. */
export function localArcadeCourse(trackId: number): DriveCourse {
  return arcadeCourse(trackId, trackId === 1 ? SHINKO_1986 : undefined, true);
}

const roadside = new WeakMap<DriveCourse, TrackEnvironment['objects']>();
/** Keep signs and trees at their original distance from the road edge, and oil at
 * its fraction of the carriageway. Physics and both renderers use these same positions. */
export function arcadeDriveEnvironmentAt(trackId: number, tick: number, course?: DriveCourse): TrackEnvironment {
  const env = arcadeEnvironmentAt(trackId, tick);
  if (!course?.periodWidths) return env;
  let objects = roadside.get(course);
  if (!objects) {
    objects = Object.freeze(env.objects.map(object => {
      const half = sampleCourse(course, object.progress / 1000).halfWidth * 1000;
      const x = object.kind === 'oil' ? object.x * half / 6000 : object.x + Math.sign(object.x) * (half - 6000);
      return Object.freeze({ ...object, x });
    }));
    roadside.set(course, objects);
  }
  return { ...env, objects };
}

/** An Arcade race on its real road: RaceV1's public weather and roadside catalog. Trees stand behind the rails. */
export function arcadeDriveRace(trackId: number, tunes: readonly CarTune[], course = localArcadeCourse(trackId),
  steeringSlot?: number, steeringVersion?: DriveRace['steeringVersion'], contactVersion?: ContactVersion): DriveRace {
  const props: DriveProp[] = arcadeDriveEnvironmentAt(trackId, 0, course).objects.filter(object => object.kind !== 'tree').map(object => object.kind === 'oil'
    ? { kind: 'oil', s: object.progress / 1000, d: object.x / 1000, halfLength: object.halfLength / 1000, halfWidth: object.halfWidth / 1000 }
    : { kind: 'sign', s: object.progress / 1000, d: object.x / 1000, halfLength: 0.25, halfWidth: 1.0 });
  return new DriveRace({ course, specs: tunes.map(vehicleSpec), grid: grid(course, tunes.length, 1.8), props, steeringSlot, steeringVersion, contactVersion,
    weather: tick => { const env = arcadeEnvironmentAt(trackId, Math.min(tick, course.maxTicks)); return { rain: env.rain > 0, wind: env.wind * 25 }; } });
}

const streetCourses = new WeakMap<CompiledStreetTrack, Map<StreetDriveRevision, DriveCourse>>();
export function streetCourse(track: CompiledStreetTrack, revision: StreetDriveRevision = CURRENT_STREET_REVISION): DriveCourse {
  let cache = streetCourses.get(track);
  if (!cache) streetCourses.set(track, cache = new Map());
  let course = cache.get(revision);
  if (!course) cache.set(revision, course = streetDriveCourse(track, revision));
  return course;
}

/** Street routes keep the native draft's schedule: rain across the middle three fifths, a cycling crosswind. */
export function streetWeather(maxTicks: number): (tick: number) => { rain: boolean; wind: number } {
  return tick => ({ rain: tick >= Math.floor(maxTicks / 5) && tick < Math.floor(maxTicks * 4 / 5),
    wind: Math.trunc((Math.floor(tick / 6) % 33 - 16) / 2) * 100 });
}

/** A street route with equal stock cars, its oil and breakaway props. */
export function streetDriveRace(track: CompiledStreetTrack, objects: readonly StreetObject[], roster: number, tunes?: readonly CarTune[],
  revision: StreetDriveRevision = CURRENT_STREET_REVISION, steeringSlot?: number, steeringVersion?: DriveRace['steeringVersion'], contactVersion?: ContactVersion): DriveRace {
  const course = streetCourse(track, revision);
  objects = periodStreetObjects(track, objects, revision);
  const props: DriveProp[] = objects.map(object => ({ kind: object.kind === 'oil' ? 'oil' : object.kind === 'tree_planter' ? 'planter' : 'sign',
    s: object.progressMm / 1000, d: object.lateralMm / 1000, halfLength: object.halfLengthMm / 1000, halfWidth: object.halfWidthMm / 1000 }));
  return new DriveRace({ course, specs: Array.from({ length: roster }, (_, slot) => vehicleSpec(tunes?.[slot] ?? STOCK_TUNE)),
    grid: grid(course, roster, 1.1), props, steeringSlot, steeringVersion, contactVersion, weather: streetWeather(track.maxTicks) });
}

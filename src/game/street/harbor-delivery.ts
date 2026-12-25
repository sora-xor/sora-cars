import { CatmullRomCurve3, Vector3 } from 'three';
import { CONTROL } from '../rules';
import { DriveRace } from '../drive/race';
import { streetCourse } from '../drive/setup';
import { vehicleSpec } from '../drive/vehicle';
import { DriveStreetSession, type DriveStreetState } from '../drive/street';
import type { CompiledStreetTrack, StreetSample } from './track';

/** A fictional route on the redevelopment map. It is local story geometry, outside the native street catalog. */
export const DELIVERY_ROUTE = 'yokohama-delivery-1986';
export const DELIVERY_MUSIC_SECONDS = 138.223;
export const DELIVERY_STOPS = [
  { at: 1000, ja: 'パン屋・積み込み', en: 'Bakery · load the bread' },
  { at: 2700, ja: '外ふ頭・受付印', en: 'Outer quay · receiving stamp' },
  { at: 4800, ja: '港の配達所・帰着', en: 'Original depot · return' },
] as const;
const lengthMetres = DELIVERY_STOPS[2].at;

function deliveryTrack(): CompiledStreetTrack {
  // Trace the narrow shopping street, swing east to the outer quay, then come back along the waterfront.
  const blocks = [[0, 0], [0, 240], [95, 365], [230, 370], [310, 485], [490, 500], [595, 425],
    [750, 425], [840, 340], [835, 180], [735, 105], [460, 105], [340, 10], [185, -115], [50, -90]];
  const curve = new CatmullRomCurve3(blocks.map(([east, north]) => new Vector3(east, 0, north)), true);
  curve.arcLengthDivisions = 4096;
  const scale = lengthMetres / curve.getLength(), samples: StreetSample[] = [];
  let previousHeading = 0;
  for (let i = 0; i <= 960; i++) {
    const fraction = i / 960, point = curve.getPointAt(fraction), tangent = curve.getTangentAt(fraction);
    const angle = Math.atan2(tangent.x, tangent.z) / (2 * Math.PI);
    const heading = i ? angle + Math.round(previousHeading - angle) : angle;
    const p = i * 5;
    samples.push({ progressMm: p * 1000, eastMm: Math.round(point.x * scale * 1000), northMm: Math.round(point.z * scale * 1000),
      elevationMm: 1600, halfWidthMm: p < 1500 ? 5300 : 6800, headingMicroturn: Math.round(heading * 1e6),
      turnPerMetre: i ? Math.round((heading - previousHeading) * 1e6 / 5) : 0, sector: p < 600 ? 0 : p < 1450 ? 1 : p < 3450 ? 2 : 3 });
    previousHeading = heading;
  }
  return { id: DELIVERY_ROUTE, name: { ja: '横浜・外ふ頭のパン便', en: 'Yokohama · Outer-quay bread round' },
    version: 1, topology: 'circuit', year: 1986, originE7: [354450000, 1396500000], lengthMm: lengthMetres * 1000,
    laps: 1, maxTicks: 27000, targetMs: 0, samples,
    gates: DELIVERY_STOPS.map((stop, i) => ({ id: ['bakery-loading', 'outer-quay-stamp', 'depot-return'][i]!, sample: stop.at / 5 })),
    sound: { asset: 'assets/music/two-places-set.m4a', sha256: '85acd5c10da1bb51548a309e86492c93f9afe323f260ab2dfc0079517bd693ad', durationMs: Math.round(DELIVERY_MUSIC_SECONDS * 1000), cuesMs: [0] },
    qualification: { historicalAlignment: false, nativeParity: false, proof: false } };
}
let track: CompiledStreetTrack | undefined;
export function harborDeliveryTrack(): CompiledStreetTrack {
  return track ??= deliveryTrack();
}

/** Both working stops bring the car to rest. No race position or time gained en route moves the clerk's opening time. */
export class HarborDeliverySession extends DriveStreetSession {
  stopsCompleted = 0;
  private handlingTicks = 0;
  constructor() {
    const track = harborDeliveryTrack();
    // The loaded depot van has a small engine and a 60 km/h road governor.
    const van = { ...vehicleSpec(), power: 38000, topSpeed: 60 / 3.6 };
    const race = new DriveRace({ course: streetCourse(track), specs: [van], props: [], steeringSlot: 0,
      grid: [{ s: 0, d: -1.1 }], weather: () => ({ rain: false, wind: 0 }) });
    super(track, [], 1, [0], race);
  }
  get atCounter(): boolean { return this.handlingTicks > 0; }
  override step(controls: readonly number[]): DriveStreetState {
    const car = this.race.cars[0]!;
    if (this.handlingTicks > 0) {
      const state = super.step([0]);
      if (--this.handlingTicks === 0) this.stopsCompleted++;
      return state;
    }
    const state = super.step(controls.map(input => input & ~CONTROL.boost));
    const stop = DELIVERY_STOPS[this.stopsCompleted];
    if (!state.done && stop && this.stopsCompleted < 2 && car.s >= stop.at) {
      car.s = stop.at; car.u = 0; car.v = 0; car.r = 0; car.psi = 0; car.steer = 0;
      this.handlingTicks = 75;
      return this.state;
    }
    return state;
  }
  get delivered(): boolean { return this.stopsCompleted === 2 && this.state.cars[0]!.status === 1; }
}

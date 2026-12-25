import { approachAt } from './fixtures';
import { FLORA_STRIDE } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { periodCityPlantingClear, poseAt, type PeriodCityCourse, type PeriodCityLayout, type PeriodSide } from './layout';
import { roadPlantingClear } from './planting';
import { banks } from './roads-banks';
import { roadRegion, type Route } from './roads-plan';

// The level parts of the verge, between the lamp stations. Positive is left.
// Keep the clearings between Hakone's hydrangea beds, off the Keage
// incline and port viaduct, and away from the large terminal stands.
const sites: Partial<Record<Route | 'yokohama', number[]>> = {
  iroha: [1336, 2556, -5496], nara: [3304, 5752], kyoto: [-5144], aizu: [-7272],
  hakone: [1512, 5288], nikko: [5000], yokohama: [-4696],
};

export interface Stop {
  p: number;
  side: PeriodSide;
  approach: number;
  x: number; y: number; z: number; yaw: number;
  bottom: number;
  lip: Vec3[];
}

const FRONT = -.78, BACK = .67, HALF = 1.92;

// The world plants its own ground cover and lays rails after the city has
// selected sites. Share only the accepted stops, including their road side.
const planned = new WeakMap<PeriodCityCourse, Stop[]>();
export function courseStops(course: PeriodCityCourse): readonly Stop[] {
  return planned.get(course) ?? [];
}

/** Keep the full spread of a tuft or shrub off the landing and the walk to the kerb. */
export function stopPlantingClear(stops: readonly Stop[], x: number, z: number, radius: number): boolean {
  for (const stop of stops) {
    const dx = x - stop.x, dz = z - stop.z;
    if (Math.abs(dx) > 5 + radius || Math.abs(dz) > 5 + radius) continue;
    const c = Math.cos(stop.yaw), s = Math.sin(stop.yaw), v = dx * s + dz * c;
    if (Math.abs(dx * c - dz * s) < HALF + .22 + radius && v > -3.7 - radius && v < BACK + .22 + radius) return false;
  }
  return true;
}

export function planStops(layout: PeriodCityLayout): Stop[] {
  const stops: Stop[] = [];
  planned.set(layout.course, stops);
  const region = roadRegion(layout) ?? (layout.street.namedWarehouse ? 'yokohama' : undefined);
  if (!region || !sites[region]) return stops;
  const port = region === 'yokohama';
  const rocks = port ? [] : banks(layout, region);
  for (const station of sites[region]) {
    const p = Math.abs(station), side = station > 0 ? 1 : -1;
    if (p >= layout.course.length || !layout.open.some(r => r.side === side && r.district === (port ? 'park' : 'forest')
      && r.start + 12 < p && p < r.end - 12)) continue;
    if (layout.crossings.some(c => Math.abs(c.p - p) < (c.half ?? c.span / 2) + 18)
      || layout.landmarks.some(l => Math.abs(l.p - p) < l.length / 2 + 14)
      || approachAt(layout.street.approaches ?? [], p, side, 6) || approachAt(layout.railApproaches, p, side, 6)) continue;

    // Fit between the promenade and the hedge at the port. On the hills, keep
    // a full walk in front of the bench and off the verge of *every* road leg.
    const at = poseAt(layout.course, p), setback = port ? 2.7 : 3.65;
    const yaw = at.heading + side * Math.PI / 2, c = Math.cos(yaw), s = Math.sin(yaw);
    const x = at.x + s * (at.width + setback), z = at.z + c * (at.width + setback);
    if (!roadPlantingClear(layout.course, x, z, port ? 2.45 : 3)
      || !periodCityPlantingClear(layout, x, z, 3)
      || rocks.some(rock => Math.hypot(rock.x - x, rock.z - z) < 9)
      || stops.some(stop => Math.hypot(stop.x - x, stop.z - z) < 20)) continue;

    // The woodland can be cut out of the paved ground sampler. Check its
    // continuous hillside too, including the six-metre retaining wall probe.
    let low = Infinity, high = -Infinity;
    const lip: Vec3[] = [];
    for (const u of [-HALF, 0, HALF]) {
      const edge = poseAt(layout.course, p - side * u);
      const kerb = region === 'hakone' ? 1.88 : 1.63;
      const dx = edge.x + side * Math.cos(edge.heading) * (edge.width + kerb) - x;
      const dz = edge.z - side * Math.sin(edge.heading) * (edge.width + kerb) - z;
      const bank = layout.groundHeightAt(edge.x + side * Math.cos(edge.heading) * (edge.width + 6),
        edge.z - side * Math.sin(edge.heading) * (edge.width + 6));
      if (bank !== null && (bank < edge.y - .4 || bank > edge.y + 2.4)) break;
      lip.push([dx * c - dz * s, edge.y + (region === 'hakone' ? .203 : .16), dx * s + dz * c]);
      for (const v of [-1.25, 0, BACK]) {
        const wx = x + u * c + v * s, wz = z - u * s + v * c;
        const height = layout.vegetationGroundHeightAt(wx, wz) ?? layout.groundHeightAt(wx, wz) ?? NaN;
        low = Math.min(low, height);
        high = Math.max(high, height);
      }
    }
    if (lip.length !== 3 || lip.some(point => point[2] > FRONT - .12) || !Number.isFinite(high + low)
      || high - low > .56 || high > at.y + .31 || low < at.y - .64) continue;
    const y = Math.max(at.y + .188, high + .09);
    stops.push({ p, side, approach: 6.8, x, y, z, yaw, bottom: low - y - .32, lip: lip.map(([u, h, v]) => [u, h - y, v]) });
  }
  return stops;
}

function forecourt(b: CityMeshBuilder, { lip, bottom }: Stop): void {
  // The model's four supports are level. Give the foundation a buried skirt
  // and slope just the two entrance flags down to the actual kerb bevel.
  b.tint('#696761').box('stone', -HALF, HALF, bottom, -.068, FRONT, BACK, 'bf');
  for (let i = 0; i < 4; i++) {
    const x = (i - 2) * HALF / 2;
    b.tint(['#ada89c', '#a49e91', '#aca699', '#afa99f'][i]!).box('stone', x + .004, x + HALF / 2 - .004, -.068, 0, FRONT, BACK);
  }
  for (let i = 0; i < 2; i++) {
    const l = lip[i]!, r = lip[i + 1]!, u = (i - 1) * HALF;
    b.tint(i ? '#aaa497' : '#a19f93').face('stone', [l, r, [u + HALF, 0, FRONT], [u, 0, FRONT]], [0, 1, 0]);
    const sign = i ? 1 : -1, edge = i ? r : l;
    b.tint('#797568').face('stone', [edge, [edge[0], bottom, edge[2]], [sign * HALF, bottom, FRONT], [sign * HALF, 0, FRONT]], [sign, 0, 0]);
    b.face('stone', [l, [l[0], bottom, l[2]], [r[0], bottom, r[2]], r], [0, 0, -1]);
  }
  // Granite edging and the slotted cast iron drain at the downhill end.
  for (let i = -3; i < 3; i++)
    b.tint(i % 2 ? '#898478' : '#958f81').box('stone', i * .64 + .004, i * .64 + .636, 0, .087, .515, BACK);
  const grate = lip[0]![1] < lip[2]![1] ? -1.732 : 1.732;
  b.tint('#534e47').box('metal', grate - .116, grate + .116, 0, .012, -.67, -.07);
  for (let i = 0; i < 12; i++)
    b.tint('#181a1b').flat('metal', grate - .09, grate + .09, -.65 + .049 * i, -.622 + .049 * i, .016);
}

export function stopFurniture(b: CityMeshBuilder, stops: readonly Stop[], key: number, length: number,
  add: (x: number, y: number, z: number, yaw: number) => void): void {
  for (const stop of stops) {
    const { x, y, z, yaw, p } = stop, owner = Math.floor(p / length);
    if (Math.abs(owner - key) > 1) continue;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = b.flora.length - FLORA_STRIDE; i >= 0; i -= FLORA_STRIDE) {
      const dx = b.flora[i + 1]! + b.originX - x, dz = b.flora[i + 3]! + b.originZ - z;
      const v = dx * s + dz * c;
      if (Math.abs(dx * c - dz * s) < 2.75 && v > -3.7 && v < 1.6) b.flora.splice(i, FLORA_STRIDE);
    }
    if (owner !== key) continue;
    b.frame(x, y, z, yaw);
    forecourt(b, stop);
    // Light cast by the fluorescent tube just inside the timetable hood.
    b.wallLamp(1.225, 1.785, -.158, .68, p);
    b.beacon(1.225, 1.785, -.158, 1.65, 1.45, 1.02, .28);
    const print = b.print;
    b.print = [0, 0, 1, 1];
    b.colour.setRGB(.115, 0, 7);
    b.flat('pool', .54, 1.91, -.16, FRONT, .009);
    b.flat('pool', .54, 1.91, -.16, .27, .009);
    b.print = print;
    b.frame(0, 0, 0, 0);
    add(x, y, z, yaw);
  }
}

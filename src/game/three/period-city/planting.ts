import { courseDrawing, type DriveCourse } from '../../drive/course';
import { poseAt, type PeriodCityCourse, type PeriodCityPose } from './layout';
import type { CityMeshBuilder } from './geometry';
import { FLORA_KIND, FLORA_STRIDE } from './flora';

interface Span {
  a: PeriodCityPose;
  dx: number;
  dz: number;
  dw: number;
  quadratic: number;
}

// Index all legs, including Arcade lead-ins and run-offs. The nearest centreline
// can be a narrow road while a wider return leg covers the very same planting.
const CELL = 16;
type Grid = Map<number, Map<number, Span[]>>;
const grids = new WeakMap<PeriodCityCourse, Grid>();

function indexRoad(course: PeriodCityCourse): Grid {
  const grid: Grid = new Map();
  for (let i = 1; i < course.poses.length; i++) {
    const a = course.poses[i - 1]!, b = course.poses[i]!;
    const dx = b.x - a.x, dz = b.z - a.z, dw = b.width - a.width;
    const span = { a, dx, dz, dw, quadratic: dx * dx + dz * dz - dw * dw };
    const x0 = Math.floor(Math.min(a.x - a.width, b.x - b.width) / CELL);
    const x1 = Math.floor(Math.max(a.x + a.width, b.x + b.width) / CELL);
    const z0 = Math.floor(Math.min(a.z - a.width, b.z - b.width) / CELL);
    const z1 = Math.floor(Math.max(a.z + a.width, b.z + b.width) / CELL);
    for (let x = x0; x <= x1; x++) {
      let column = grid.get(x);
      if (!column) grid.set(x, column = new Map());
      for (let z = z0; z <= z1; z++) {
        const cell = column.get(z);
        if (cell) cell.push(span);
        else column.set(z, [span]);
      }
    }
  }
  grids.set(course, grid);
  return grid;
}

/** Keep a circular footprint clear of every piece of asphalt, in world metres.
 * The swept road half-width encloses both triangles of each ribbon even as
 * the heading turns. Check the whole span, including the inside of tapers. */
export function roadPlantingClear(course: PeriodCityCourse, x: number, z: number, radius: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(radius) || radius < 0) return false;
  const grid = grids.get(course) ?? indexRoad(course);
  const x1 = Math.floor((x + radius) / CELL), z1 = Math.floor((z + radius) / CELL);
  for (let ix = Math.floor((x - radius) / CELL); ix <= x1; ix++) {
    const column = grid.get(ix);
    if (!column) continue;
    for (let iz = Math.floor((z - radius) / CELL); iz <= z1; iz++) {
      const spans = column.get(iz);
      if (!spans) continue;
      for (const { a, dx, dz, dw, quadratic } of spans) {
        const u = x - a.x, v = z - a.z, width = a.width + radius;
        // Minimise |(u,v) - t*(dx,dz)|² - (width + t*dw)². If one end
        // disc contains the other, only the larger disc needs testing.
        const t = quadratic > 0 ? Math.max(0, Math.min(1, (u * dx + v * dz + width * dw) / quadratic)) : dw > 0 ? 1 : 0;
        const rx = u - t * dx, rz = v - t * dz, r = width + t * dw;
        if (rx * rx + rz * rz <= r * r) return false;
      }
    }
  }
  return true;
}

const arcadeRoads = new WeakMap<DriveCourse, PeriodCityCourse>();
/** Canvas draws one unrolled road strip. Check the same physical bends as 3D
 * before projecting a tree. Positive lateral metres are right in Canvas. */
export function arcadeTreeClear(drive: DriveCourse, progress: number, lateral: number, radius: number): boolean {
  let course = arcadeRoads.get(drive);
  if (!course) {
    course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
    arcadeRoads.set(drive, course);
  }
  const at = poseAt(course, progress);
  return roadPlantingClear(course, at.x - Math.cos(at.heading) * lateral, at.z + Math.sin(at.heading) * lateral, radius);
}

// Allow high branches over the kerb. Protect the lower stems of leaning
// willows and crooked black pines, and the spread of the shorter verge plants.
const radii: Record<number, number> = {
  [FLORA_KIND.sakura]: 1.1, [FLORA_KIND.maple]: 1.1, [FLORA_KIND.beech]: 1.1, [FLORA_KIND.cedar]: 1, [FLORA_KIND.willow]: 1.6, [FLORA_KIND.pine]: 2,
  [FLORA_KIND.susuki]: .6, [FLORA_KIND.grass]: .3, [FLORA_KIND.bush]: .6, [FLORA_KIND.sward]: .9,
};

/** Filter the finished chunk once for both tree and understory renderers.
 * Generating first preserves the seeded placements of all surviving plants. */
export function clearRoadFlora(course: PeriodCityCourse, builder: CityMeshBuilder): void {
  const { flora, originX, originZ } = builder;
  let kept = 0;
  for (let i = 0; i < flora.length; i += FLORA_STRIDE) {
    const radius = radii[flora[i]!]! * flora[i + 5]!;
    if (!roadPlantingClear(course, originX + flora[i + 1]!, originZ + flora[i + 3]!, radius)) continue;
    if (kept !== i) flora.copyWithin(kept, i, i + FLORA_STRIDE);
    kept += FLORA_STRIDE;
  }
  flora.length = kept;
}

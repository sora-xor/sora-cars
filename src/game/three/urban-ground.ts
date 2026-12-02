import * as THREE from 'three';
import { scannedSurface } from './surfaces';

export interface UrbanGroundPose { x: number; y: number; z: number; heading: number; width: number; p: number }
export type Point = { x: number; z: number };
type Line = { a: number; b: number; c: number };
export type Cut = { lines: Line[]; minX: number; maxX: number; minZ: number; maxZ: number };
type Segment = { a: UrbanGroundPose; b: UrbanGroundPose; dx: number; dz: number; length2: number };

function segmentFraction(segment: Segment, x: number, z: number): number {
  return THREE.MathUtils.clamp(((x - segment.a.x) * segment.dx + (z - segment.a.z) * segment.dz) / segment.length2, 0, 1);
}

function segmentDistance(segment: Segment, x: number, z: number, t = segmentFraction(segment, x, z)): number {
  return Math.hypot(x - segment.a.x - t * segment.dx, z - segment.a.z - t * segment.dz);
}

const GRID = 8;
const SEGMENT_CELL = 64;
const GRADE_CELL = SEGMENT_CELL / 2;
const GRADE_BLEND = 12;
const CHUNK = 256;
const EXTENT = 110;
// A small margin lives beneath the existing 1.65 m shoulder. It also separates
// float32 ground vertices from the exact road boundary after GPU upload.
const ROAD_MARGIN = 0.08;
const HEIGHT_OFFSET = -0.08;
const cross = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
export function area2(polygon: readonly Point[]): number {
  let sum = 0;
  for (let i = 1; i + 1 < polygon.length; i++) sum += cross(polygon[0]!, polygon[i]!, polygon[i + 1]!);
  return sum;
}
const distance = (line: Line, p: Point) => line.a * p.x + line.b * p.z + line.c;

/** Subtract a convex road footprint. Every emitted fragment is convex. The
 * initial separation test keeps the triangulation of disjoint polygons intact. */
export function subtract(polygon: Point[], cut: Cut, fragments: Point[][] = []): Point[][] {
  if (cut.lines.some(line => polygon.every(p => distance(line, p) <= 0))) {
    fragments.push(polygon);
    return fragments;
  }
  let remaining = polygon;
  const signed: number[] = [];
  for (const line of cut.lines) {
    let insideCount = 0;
    for (let i = 0; i < remaining.length; i++) {
      const d = distance(line, remaining[i]!);
      signed[i] = d;
      if (d >= 0) insideCount++;
    }
    if (insideCount === remaining.length) continue;
    if (!insideCount) {
      if (Math.abs(area2(remaining)) > 1e-8) fragments.push(remaining);
      break;
    }
    const inside: Point[] = [], outside: Point[] = [];
    let a = remaining[remaining.length - 1]!, da = signed[remaining.length - 1]!;
    for (let i = 0; i < remaining.length; i++) {
      const b = remaining[i]!, db = signed[i]!;
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db), intersection = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
        inside.push(intersection); outside.push(intersection);
      }
      (db >= 0 ? inside : outside).push(b);
      a = b; da = db;
    }
    if (Math.abs(area2(outside)) > 1e-8) fragments.push(outside);
    if (inside.length < 3) break;
    remaining = inside;
  }
  return fragments;
}

/** The tile starts at minimum X/Z; its third corner is the opposite extreme. */
export function clipGroundTile(tile: Point[], cuts: readonly Cut[]): Point[][] {
  const min = tile[0]!, max = tile[2]!;
  let fragments = [tile], scratch: Point[][] = [];
  for (const cut of cuts) {
    if (cut.minX > max.x || cut.maxX < min.x || cut.minZ > max.z || cut.maxZ < min.z) continue;
    for (const polygon of fragments) subtract(polygon, cut, scratch);
    if (!scratch.length) return scratch;
    const previous = fragments;
    fragments = scratch;
    scratch = previous;
    scratch.length = 0;
  }
  return fragments;
}

export function roadCut(points: Point[]): Cut | null {
  if (Math.abs(area2(points)) < 1e-8) return null;
  // Minkowski sum with an 8 cm square. A convex hull gives a bounded buffer
  // even for nearly degenerate road triangles; offset-line miters could stretch
  // arbitrarily far at an acute bend.
  const cloud: Point[] = [];
  let minZ = Infinity, maxZ = -Infinity;
  for (const p of points) {
    const left = p.x - ROAD_MARGIN, right = p.x + ROAD_MARGIN;
    const low = p.z - ROAD_MARGIN, high = p.z + ROAD_MARGIN;
    cloud.push({ x: left, z: low }, { x: left, z: high }, { x: right, z: low }, { x: right, z: high });
    minZ = Math.min(minZ, low); maxZ = Math.max(maxZ, high);
  }
  cloud.sort((a, b) => a.x - b.x || a.z - b.z);
  const expanded: Point[] = [];
  const appendHalf = (reverse: boolean) => {
    const start = expanded.length;
    for (let j = 0; j < cloud.length; j++) {
      const p = cloud[reverse ? cloud.length - 1 - j : j]!;
      while (expanded.length - start >= 2 && cross(expanded[expanded.length - 2]!, expanded[expanded.length - 1]!, p) <= 0) expanded.pop();
      expanded.push(p);
    }
    expanded.pop(); // The other half starts at this endpoint.
  };
  appendHalf(false); appendHalf(true);
  const lines = expanded.map((a, i): Line => {
    const b = expanded[(i + 1) % expanded.length]!, dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    return { a: -dz / length, b: dx / length, c: (dz * a.x - dx * a.z) / length };
  });
  return { lines, minX: cloud[0]!.x, maxX: cloud[cloud.length - 1]!.x, minZ, maxZ };
}

export class SpatialIndex<T> {
  private readonly cells = new Map<string, T[]>();
  constructor(private readonly size: number) {}
  add(value: T, minX: number, maxX: number, minZ: number, maxZ: number): void {
    for (let x = Math.floor(minX / this.size); x <= Math.floor(maxX / this.size); x++)
      for (let z = Math.floor(minZ / this.size); z <= Math.floor(maxZ / this.size); z++) {
        const key = `${x}:${z}`, items = this.cells.get(key);
        if (items) items.push(value); else this.cells.set(key, [value]);
      }
  }
  at(x: number, z: number): readonly T[] { return this.cells.get(`${Math.floor(x / this.size)}:${Math.floor(z / this.size)}`) ?? []; }
  box(minX: number, maxX: number, minZ: number, maxZ: number): T[] {
    const result = new Set<T>();
    for (let x = Math.floor(minX / this.size); x <= Math.floor(maxX / this.size); x++)
      for (let z = Math.floor(minZ / this.size); z <= Math.floor(maxZ / this.size); z++)
        for (const value of this.cells.get(`${x}:${z}`) ?? []) result.add(value);
    return [...result];
  }
}

/** World-space urban ground with the native pavement footprint removed.
 * Unlike a wide route ribbon, the ground cannot fold back over a sharp bend.
 * Its XZ polygons exclude every road triangle regardless of road elevation;
 * lowering the ground or relying on depth bias is not the protection mechanism.
 * The optional material lets the caller retain its shared scanned ground setup.
 */
export function createUrbanGround(poses: readonly UrbanGroundPose[], material?: THREE.Material,
  exclude?: (x: number, z: number) => boolean): THREE.Group {
  const group = new THREE.Group(); group.name = 'Urban ground outside native pavement';
  group.userData.urbanGround = 'road-footprint-excluded-v1';
  if (poses.length < 2) return group;
  if (poses.some(p => ![p.x, p.y, p.z, p.heading, p.width, p.p].every(Number.isFinite) || p.width <= 0)) {
    throw new Error('Urban ground requires finite native route poses with positive road widths.');
  }
  const cuts = new SpatialIndex<Cut>(GRADE_CELL), segments = new SpatialIndex<Segment>(SEGMENT_CELL);
  let cutCount = 0;
  const edge = (pose: UrbanGroundPose, sign: number): Point => ({ x: pose.x + Math.cos(pose.heading) * pose.width * sign,
    z: pose.z - Math.sin(pose.heading) * pose.width * sign });
  for (let i = 0; i < poses.length - 1; i++) {
    const a = poses[i]!, b = poses[i + 1]!, dx = b.x - a.x, dz = b.z - a.z;
    const segment = { a, b, dx, dz, length2: dx * dx + dz * dz };
    if (segment.length2 > 1e-10) segments.add(segment, Math.min(a.x, b.x) - EXTENT - 16, Math.max(a.x, b.x) + EXTENT + 16,
      Math.min(a.z, b.z) - EXTENT - 16, Math.max(a.z, b.z) + EXTENT + 16);
    // These are exactly the two triangles emitted for the native asphalt by
    // world.ts, rather than an approximation using a centerline distance test.
    const corners = [edge(a, -1), edge(a, 1), edge(b, 1), edge(b, -1)];
    for (const indices of [[0, 2, 1], [0, 3, 2]]) {
      const cut = roadCut(indices.map(index => corners[index]!));
      if (cut) { cuts.add(cut, cut.minX, cut.maxX, cut.minZ, cut.maxZ); cutCount++; }
    }
  }

  const minX = Math.floor((Math.min(...poses.map(p => p.x)) - EXTENT) / GRID) * GRID;
  const maxX = Math.ceil((Math.max(...poses.map(p => p.x)) + EXTENT) / GRID) * GRID;
  const minZ = Math.floor((Math.min(...poses.map(p => p.z)) - EXTENT) / GRID) * GRID;
  const maxZ = Math.ceil((Math.max(...poses.map(p => p.z)) + EXTENT) / GRID) * GRID;

  // Distance to a segment is 1-Lipschitz. Moving from the centre to a corner
  // changes any distance by at most half the diagonal. The gap between two
  // distances can therefore change by at most the full cell diagonal.
  // Enlarge both bounds for floating-point roundoff at the scale of this course.
  const roundoff = 64 * Number.EPSILON * Math.max(1, Math.abs(minX), Math.abs(maxX), Math.abs(minZ), Math.abs(maxZ));
  const cellRadius = GRADE_CELL * Math.SQRT1_2 + roundoff;
  type GradeCell = { distance: number; segments: Segment[]; cuts?: Cut[] };
  const gradeColumns = new Map<number, Map<number, GradeCell>>();
  const centerDistances2: number[] = [];
  const gradeCell = (x: number, z: number): GradeCell => {
    const ix = Math.floor(x / GRADE_CELL), iz = Math.floor(z / GRADE_CELL);
    let column = gradeColumns.get(ix);
    if (!column) { column = new Map(); gradeColumns.set(ix, column); }
    const cached = column.get(iz);
    if (cached) return cached;
    const nearby = segments.at(x, z);
    const cx = (ix + 0.5) * GRADE_CELL, cz = (iz + 0.5) * GRADE_CELL;
    let nearest2 = Infinity;
    for (let i = 0; i < nearby.length; i++) {
      const segment = nearby[i]!, t = segmentFraction(segment, cx, cz);
      const dx = cx - segment.a.x - t * segment.dx, dz = cz - segment.a.z - t * segment.dz;
      centerDistances2[i] = dx * dx + dz * dz;
      nearest2 = Math.min(nearest2, centerDistances2[i]!);
    }
    const distance = Math.sqrt(nearest2), reach2 = (distance + GRADE_BLEND + 2 * cellRadius) ** 2;
    const cell = { distance, segments: nearby.filter((_, i) => centerDistances2[i]! <= reach2) };
    column.set(iz, cell);
    return cell;
  };

  // Keep projections for the weighted sum once its nearest distance is known.
  const distances: number[] = [], heights: number[] = [];
  const sampleGround = (x: number, z: number): { y: number; distance: number } => {
    const cell = gradeCell(x, z);
    // A segment outside the current upper bound plus the blend radius contributes
    // zero. Compare squared distances first, retaining the original Euclidean
    // distance and summation order for every possible contributor.
    let nearest = Infinity, count = 0;
    let reach2 = (cell.distance + cellRadius + GRADE_BLEND + roundoff) ** 2;
    for (const segment of cell.segments) {
      const t = segmentFraction(segment, x, z);
      const dx = x - segment.a.x - t * segment.dx, dz = z - segment.a.z - t * segment.dz;
      if (dx * dx + dz * dz > reach2) continue;
      const distance = Math.hypot(dx, dz);
      distances[count] = distance;
      heights[count++] = segment.a.y + (segment.b.y - segment.a.y) * t;
      if (distance < nearest) {
        nearest = distance;
        reach2 = (nearest + GRADE_BLEND + roundoff) ** 2;
      }
    }
    // A compact blend of neighboring route grades avoids abrupt Voronoi ridges
    // between streets while keeping nearby building foundations at local grade.
    let weightedHeight = 0, weights = 0;
    for (let i = 0; i < count; i++) {
      const distance = distances[i]!, support = 1 - (distance - nearest) / GRADE_BLEND;
      if (support <= 0) continue;
      const weight = support ** 3 / Math.max(4, distance * distance);
      weightedHeight += heights[i]! * weight; weights += weight;
    }
    return { y: (weights ? weightedHeight / weights : poses[0]!.y) + HEIGHT_OFFSET, distance: nearest };
  };

  const positions: number[] = [], normals: number[] = [], roadDistances: number[] = [];
  const gridRows = (maxZ - minZ) / GRID + 1;
  const packGrid = Number.isSafeInteger(((maxX - minX) / GRID + 1) * gridRows);
  const gridKey = (x: number, z: number) => (x - minX) / GRID * gridRows + (z - minZ) / GRID;
  const weldKey = (x: number, z: number): string | number => {
    const gx = Math.round(x / GRID) * GRID, gz = Math.round(z / GRID) * GRID;
    if (packGrid && x === gx && z === gz) return gridKey(gx, gz);
    const sx = x.toFixed(6), sz = z.toFixed(6);
    // A road intersection can round onto a lattice corner. Use the same key
    // only when the original six-decimal strings agree, including signed zero.
    if (packGrid && Math.abs(x - gx) < 1e-6 && Math.abs(z - gz) < 1e-6 &&
        sx === gx.toFixed(6) && sz === gz.toFixed(6)) return gridKey(gx, gz);
    return `${sx}:${sz}`;
  };
  const vertices = new Map<string | number, number>(), batches = new Map<string, number[]>();
  // The two neighbouring strips share their lattice corners and resolved IDs.
  type MeshPoint = Point & { vertexIndex?: number };
  const vertex = (p: MeshPoint): number => {
    if (p.vertexIndex !== undefined) return p.vertexIndex;
    const key = weldKey(p.x, p.z), existing = vertices.get(key);
    if (existing !== undefined) {
      p.vertexIndex = existing;
      return existing;
    }
    const index = positions.length / 3;
    const sample = sampleGround(p.x, p.z);
    positions.push(p.x, sample.y, p.z); normals.push(0, 0, 0); roadDistances.push(sample.distance);
    vertices.set(key, index);
    p.vertexIndex = index;
    return index;
  };
  let nextCorners = new Map<number, MeshPoint>();
  const corner = (strip: Map<number, MeshPoint>, x: number, z: number): MeshPoint => {
    let point = strip.get(z);
    if (!point) { point = { x, z }; strip.set(z, point); }
    return point;
  };
  for (let x = minX; x < maxX; x += GRID) {
    if (x % GRADE_CELL === 0) gradeColumns.delete(x / GRADE_CELL - 1);
    const corners = nextCorners;
    nextCorners = new Map();
    for (let z = minZ; z < maxZ; z += GRID) {
      const cx = x + GRID / 2, cz = z + GRID / 2;
      // Cell inclusion needs just one segment within reach. Only emitted vertices need the blended grade.
      const cell = gradeCell(cx, cz);
      if (cell.distance > EXTENT + cellRadius) continue;
      if (cell.distance >= EXTENT - cellRadius &&
          !cell.segments.some(segment => segmentDistance(segment, cx, cz) <= EXTENT)) continue;
      // Open ground drawn by its owner (the period city's moats and parks).
      if (exclude?.(cx, cz)) continue;
      const tile = [corner(corners, x, z), corner(nextCorners, x + GRID, z),
        corner(nextCorners, x + GRID, z + GRID), corner(corners, x, z + GRID)];
      // Every 8 m tile in this grade cell visits intersecting cuts in the
      // same order: the first bucket on each axis is the larger of the
      // block index and the cut's first bucket. Cache the covering list.
      if (!cell.cuts) {
        const bx = Math.floor(cx / GRADE_CELL) * GRADE_CELL, bz = Math.floor(cz / GRADE_CELL) * GRADE_CELL;
        cell.cuts = cuts.box(bx, bx + GRADE_CELL, bz, bz + GRADE_CELL);
      }
      const fragments = clipGroundTile(tile, cell.cuts);
      const key = `${Math.floor(x / CHUNK)}:${Math.floor(z / CHUNK)}`;
      let batch = batches.get(key);
      if (!batch) { batch = []; batches.set(key, batch); }
      for (const polygon of fragments) for (let i = 1; i < polygon.length - 1; i++) {
        const pa = polygon[0]!, pb = polygon[i + 1]!, pc = polygon[i]!; // +Y winding
        if (Math.abs(cross(pa, pb, pc)) < 1e-8) continue;
        const ia = vertex(pa), ib = vertex(pb), ic = vertex(pc);
        const a = ia * 3, b = ib * 3, c = ic * 3;
        const abx = positions[b]! - positions[a]!, aby = positions[b + 1]! - positions[a + 1]!, abz = positions[b + 2]! - positions[a + 2]!;
        const acx = positions[c]! - positions[a]!, acy = positions[c + 1]! - positions[a + 1]!, acz = positions[c + 2]! - positions[a + 2]!;
        const nx = aby * acz - abz * acy, ny = abz * acx - abx * acz, nz = abx * acy - aby * acx;
        normals[a]! += nx; normals[a + 1]! += ny; normals[a + 2]! += nz;
        normals[b]! += nx; normals[b + 1]! += ny; normals[b + 2]! += nz;
        normals[c]! += nx; normals[c + 1]! += ny; normals[c + 2]! += nz;
        batch.push(ia, ib, ic);
      }
    }
  }
  const groundMaterial = material ?? new THREE.MeshStandardMaterial({ ...scannedSurface('forest_ground_04'),
    color: '#a9a2a6', normalScale: new THREE.Vector2(0.7, 0.7), roughness: 1 });
  // IDs are dense across the course. Remap each chunk in first-use order
  // and clear only its referenced entries before reusing the table.
  const localIds = new Uint32Array(positions.length / 3);
  let triangles = 0;
  for (const [key, indices] of batches) {
    if (!indices.length) continue;
    const globalIds: number[] = [];
    for (let i = 0; i < indices.length; i++) {
      const id = indices[i]!;
      if (!localIds[id]) localIds[id] = globalIds.push(id);
      indices[i] = localIds[id]! - 1;
    }
    const count = globalIds.length;
    const positionsOut = new Float32Array(3 * count), normalsOut = new Float32Array(3 * count);
    const uvs = new Float32Array(2 * count), distancesOut = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const id = globalIds[i]!, at = 3 * id, x = positions[at]!, z = positions[at + 2]!;
      localIds[id] = 0;
      positionsOut[3 * i] = x; positionsOut[3 * i + 1] = positions[at + 1]!; positionsOut[3 * i + 2] = z;
      const nx = normals[at]!, ny = normals[at + 1]!, nz = normals[at + 2]!, length = Math.hypot(nx, ny, nz) || 1;
      normalsOut[3 * i] = nx / length; normalsOut[3 * i + 1] = ny / length; normalsOut[3 * i + 2] = nz / length;
      uvs[2 * i] = x / 3.15; uvs[2 * i + 1] = z / 3.15; distancesOut[i] = roadDistances[id]!;
    }
    const geometry = new THREE.BufferGeometry(); geometry.setIndex(indices);
    geometry.setAttribute('position', new THREE.BufferAttribute(positionsOut, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normalsOut, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setAttribute('roadDistance', new THREE.BufferAttribute(distancesOut, 1));
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, groundMaterial); mesh.name = `Urban ground ${key}`; mesh.receiveShadow = true; group.add(mesh);
    triangles += indices.length / 3;
  }
  group.userData.groundStats = { nativeRoadTrianglesExcluded: cutCount, marginMetres: ROAD_MARGIN, triangles, vertices: positions.length / 3,
    gridMetres: GRID, chunks: group.children.length };
  return group;
}

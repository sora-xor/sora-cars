import * as THREE from 'three';
import { terrainBankAt, terrainBankFactor, terrainCanopyAt } from './terrain';
import { SpatialIndex, area2, clipGroundTile, roadCut, type Cut, type Point } from './urban-ground';

export interface ArcadeGroundPose { x: number; y: number; z: number; heading: number; width: number; p: number }
/** How the land stands on one side of one road station: the ground ends `edge` metres past the road's edge (at a quay,
 * a sea wall, a gorge under a bridge; Infinity where it runs on), and a `flat` side stays at the road's level (quays,
 * harbour, a gorge's banks) where other sides keep the 18 m strip and then rise or fall with the banks
 * (terrain.ts `terrainHeightAt`, shaped by the course's relief). */
export interface ArcadeGroundSide { readonly edge: number; readonly flat: boolean; readonly paved?: boolean }
export type ArcadeGroundShape = (p: number, side: -1 | 1) => ArcadeGroundSide;

export interface ArcadeGroundField {
  /** The ground's height at a point, or null over water and gorges and beyond its reach. */
  heightAt(x: number, z: number): number | null;
  /** The height and whether the point lies on the level strip or a flat side (the strip's material), not the banks;
   * `beyond`, how far past the nearest road edge it lies (the canopy's share, terrain.ts `terrainCanopyAt`). */
  sample(x: number, z: number): { height: number | null; strip: boolean; beyond?: number; pavingDistance?: number };
  /** Whether a point stands clear of every stretch of road but the one at `p`, by `margin` metres past its edge. */
  clearOfOtherLegs(x: number, z: number, p: number, margin: number): boolean;
}

interface Station {
  readonly index: number;
  readonly x: number; readonly y: number; readonly z: number; readonly cos: number; readonly sin: number;
  readonly width: number; readonly p: number; readonly left: ArcadeGroundSide; readonly right: ArcadeGroundSide;
  /** `terrainBankFactor` either side, found once. */
  readonly leftBank: number; readonly rightBank: number;
  /** Whether the blend counts this station: every other one, 10 m apart, is plenty for land this smooth. */
  readonly blends: boolean;
}
/** Stations used for the field, how far it reaches past the centre line, its index cells, and how much farther than
 * the nearest station the blend looks (a station that much farther counts under a twentieth as much). */
const STATION_STEP = 5, REACH = 150, CELL = 25, BLEND = 45;
// The squared comparison is a broad phase for the rounded Euclidean distance.
// Leave room for rounding in both squared products and their sum at the largest search radius.
const DISTANCE_PAD = 16 * Number.EPSILON * (REACH + BLEND) ** 2;
const cellKey = (ix: number, iz: number) => (ix + 32768) * 65536 + iz + 32768;

type RoadCell = { ix: number; iz: number; stations: Station[] };

function indexGroundStations(roadCells: Iterable<RoadCell>, stationCount: number) {
  // Invert the finite support of the field. Each query cell can then visit only occupied road cells,
  // in the original x-cell, z-cell and station order for the floating-point blend.
  const roadColumns = new Map<number, Map<number, RoadCell[]>>();
  const span = Math.ceil((REACH + BLEND) / CELL);
  for (const road of [...roadCells].sort((a, b) => a.ix - b.ix || a.iz - b.iz)) {
    for (let ix = road.ix - span; ix <= road.ix + span; ix++) {
      let column = roadColumns.get(ix);
      if (!column) { column = new Map(); roadColumns.set(ix, column); }
      for (let iz = road.iz - span; iz <= road.iz + span; iz++) {
        const cells = column.get(iz);
        if (cells) cells.push(road); else column.set(iz, [road]);
      }
    }
  }
  // Each query cell owns two contiguous ranges in the same station table.
  type Candidates = { nearestStart: number; blendStart: number; end: number };
  const ids: number[] = [];
  const nearestSites: Station[] = [], blendSites: Station[] = [];
  const sampleColumns = new Map<number, Map<number, Candidates>>();
  for (const [ix, roadsAtX] of roadColumns) {
    const column = new Map<number, Candidates>();
    const cx = (ix + 0.5) * CELL;
    for (const [iz, roads] of roadsAtX) {
      const cz = (iz + 0.5) * CELL;
      let anchor = roads[0]!.stations[0]!, best2 = Infinity;
      for (const road of roads) for (const s of road.stations) {
        const dx = s.x - cx, dz = s.z - cz, d2 = dx * dx + dz * dz;
        if (d2 < best2) { best2 = d2; anchor = s; }
      }
      const pad = DISTANCE_PAD + 64 * Number.EPSILON * Math.max(Math.abs(cx), Math.abs(cz)) * (REACH + BLEND);
      // Distance to the anchor increases by at most half the cell diagonal.
      // The distance from a station to the square bounds it below everywhere.
      const radius = Math.min(REACH, Math.sqrt(best2) + CELL * Math.SQRT1_2) + BLEND;
      nearestSites.length = 0; blendSites.length = 0;
      for (const road of roads) for (const s of road.stations) {
        const dx = s.x - cx, dz = s.z - cz;
        const gapX = Math.max(0, Math.abs(dx) - CELL / 2), gapZ = Math.max(0, Math.abs(dz) - CELL / 2);
        const lower2 = gapX * gapX + gapZ * gapZ;
        if (lower2 > radius * radius + pad) continue;
        // Squared distances to two point sites differ by an affine function. Its
        // minimum over the query square is at a corner. A site that loses to the
        // centre's nearest station even there cannot own any part of this cell.
        const excursion = CELL * (Math.abs(s.x - anchor.x) + Math.abs(s.z - anchor.z));
        const possible = lower2 <= REACH * REACH + pad && dx * dx + dz * dz - best2 <= excursion + pad;
        if (possible) nearestSites.push(s);
        if (s.blends || possible) blendSites.push(s);
      }
      if (!nearestSites.length) continue;
      // Break ties by the original ring traversal, then the existing x/z and station order.
      const ring = (s: Station) => Math.max(Math.abs(Math.floor(s.x / CELL) - ix), Math.abs(Math.floor(s.z / CELL) - iz));
      nearestSites.sort((a, b) => ring(a) - ring(b));
      const nearestStart = ids.length;
      for (const s of nearestSites) ids.push(s.index);
      const blendStart = ids.length;
      for (const s of blendSites) ids.push(s.index);
      column.set(iz, { nearestStart, blendStart, end: ids.length });
    }
    if (column.size) sampleColumns.set(ix, column);
  }
  const candidates = stationCount <= 65536 ? new Uint16Array(ids) : new Uint32Array(ids);
  return { sampleColumns, candidates };
}

/**
 * The land round an Arcade course on its real road. On RaceV1's gentle bends the ground was a ribbon either side of
 * the road and the banks strips beyond it, measured out from the road; on the real road a hairpin turns back inside
 * those strips, and two stretches of road a hillside apart each lay their own banks over the other. Here each road
 * station says what the land does beside it (`shape`: the 18 m strip, then the banks rising to a hillside or falling
 * to a valley) and the ground at a point blends what the stations round it say, nearer ones counting far more, so
 * one stretch of road alone keeps its own banks and two stretches meet in one hillside between them. Within a few
 * metres of a road's edge the ground is that road's own level.
 */
export function createArcadeGroundField(poses: readonly ArcadeGroundPose[], shape: ArcadeGroundShape, outerDrop = 0): ArcadeGroundField {
  const grid = new Map<number, RoadCell>();
  const stations: Station[] = [];
  let last = -Infinity;
  for (const pose of poses) if (pose.p - last >= STATION_STEP - 1e-6) {
    last = pose.p;
    const station = { index: stations.length, x: pose.x, y: pose.y, z: pose.z, cos: Math.cos(pose.heading), sin: Math.sin(pose.heading), width: pose.width, p: pose.p,
      left: shape(pose.p, 1), right: shape(pose.p, -1), leftBank: terrainBankFactor(pose.p, 1), rightBank: terrainBankFactor(pose.p, -1),
      blends: stations.length % 2 === 0 };
    stations.push(station);
    const ix = Math.floor(pose.x / CELL), iz = Math.floor(pose.z / CELL), key = cellKey(ix, iz);
    const cell = grid.get(key);
    if (cell) cell.stations.push(station);
    else grid.set(key, { ix, iz, stations: [station] });
  }
  const { sampleColumns, candidates } = indexGroundStations(grid.values(), stations.length);
  // The road's own heading at a station, as world.ts draws `point(p, lateral)`: lateral runs to the driver's left.
  const lateral = (station: Station, x: number, z: number) => (x - station.x) * station.cos - (z - station.z) * station.sin;
  /** What a station says of a point: metres above its asphalt, or null where it has no ground there. */
  const rise = (station: Station, across: number): number | null => {
    const side = across < 0 ? station.right : station.left, beyond = Math.max(0, Math.abs(across) - station.width);
    if (beyond > side.edge) return null;
    return beyond < 18 || side.flat ? -0.08 : terrainBankAt(beyond, station.p, across < 0 ? -1 : 1, across < 0 ? station.rightBank : station.leftBank);
  };
  const sample: ArcadeGroundField['sample'] = (x, z) => {
    const ix = Math.floor(x / CELL), iz = Math.floor(z / CELL), range = sampleColumns.get(ix)?.get(iz);
    if (!range) return { height: null, strip: true, beyond: NaN };
    let station: Station | undefined, nearest = REACH;
    let nearest2 = nearest * nearest + DISTANCE_PAD;
    for (let i = range.nearestStart; i < range.blendStart; i++) {
      const other = stations[candidates[i]!]!;
      const dx = x - other.x, dz = z - other.z;
      if (dx * dx + dz * dz > nearest2) continue;
      const distance = Math.hypot(dx, dz);
      if (distance < nearest || (!station && distance === nearest)) {
        nearest = distance; nearest2 = distance * distance + DISTANCE_PAD; station = other;
      }
    }
    if (!station) return { height: null, strip: true, beyond: NaN };
    const across = lateral(station, x, z), own = rise(station, across);
    const beyond = Math.max(0, Math.abs(across) - station.width), strip = beyond < 18 || (across < 0 ? station.right : station.left).flat;
    if (own === null) return { height: null, strip, beyond };
    // Smoothstep is zero through one metre beyond the road. The nearest station is
    // in its own blend with positive weight, so this interval takes its grade exactly.
    // A paved shopfront can face a wooded bank on the same stretch. Use
    // the nearest road leg for both the grade and the material at a hairpin.
    const pavingDistance = (across < 0 ? station.right : station.left).paved ? Math.abs(across) : undefined;
    if (beyond <= 1) return { height: station.y + Math.min(own, -0.08), strip, beyond, pavingDistance };
    let sum = 0, weight = 0;
    const radius = nearest + BLEND, radius2 = radius * radius + DISTANCE_PAD;
    for (let i = range.blendStart; i < range.end; i++) {
      const other = stations[candidates[i]!]!;
      if (!other.blends && other !== station) continue;
      const dx = x - other.x, dz = z - other.z;
      if (dx * dx + dz * dz > radius2) continue;
      const distance = Math.hypot(dx, dz);
      if (distance > radius) continue;
      const value = rise(other, lateral(other, x, z));
      if (value === null) continue;
      const w = 1 / (distance * distance + 16) ** 1.5;
      sum += w * (other.y + value); weight += w;
    }
    if (!weight) return { height: null, strip, beyond };
    // Beside the road the ground keeps to its own level, then the blend of the land round it takes over.
    const away = THREE.MathUtils.smoothstep(beyond, 1, 9);
    // From the lower switchbacks the outside edge of an uphill bank can
    // otherwise appear above the trees as a floating shelf. Roll that edge
    // down continuously, using the distance to the nearest leg so both roads
    // keep their own shoulders. Trees sample this same descending hillside.
    const fall = outerDrop ? outerDrop * THREE.MathUtils.smoothstep(nearest, 80, REACH) : 0;
    return { height: THREE.MathUtils.lerp(station.y + Math.min(own, -0.08), sum / weight, away) - away * fall, strip, beyond, pavingDistance };
  };
  const heightAt = (x: number, z: number): number | null => sample(x, z).height;
  const clearOfOtherLegs = (x: number, z: number, p: number, margin: number) => {
    const radius = 20 + margin, span = Math.ceil(radius / CELL), ix = Math.floor(x / CELL), iz = Math.floor(z / CELL);
    for (let dx = -span; dx <= span; dx++) for (let dz = -span; dz <= span; dz++) {
      const road = grid.get(cellKey(ix + dx, iz + dz));
      if (!road) continue;
      for (const station of road.stations) {
        if (Math.abs(station.p - p) > 30) {
          const distance = Math.hypot(x - station.x, z - station.z);
          if (distance <= radius && distance < station.width + margin) return false;
        }
      }
    }
    return true;
  };
  return { heightAt, sample, clearOfOtherLegs };
}

export interface ArcadeGroundMaterials {
  /** The level strip beside the road (where the field's `sample` says `strip`), and the banks beyond it. */
  readonly strip: THREE.Material; readonly bank: THREE.Material;
}

const GRID = 8, CHUNK = 192;
const ROAD_MARGIN = 0.08;

type GroundPoint = { p: Point; y: number };
type Shoulder = { vertices: Point[]; a: number; b: number; c: number };
// The gutter ribbon is 1.65 m wider than the asphalt and sits 15 mm below it.
// Keep the ground under it, so the outside edge still meets the slope.
function shoulderPlane(vertices: Point[], heights: number[]): Shoulder | null {
  const [u, v, w] = vertices as [Point, Point, Point], det = area2(vertices);
  if (Math.abs(det) < 1e-8) return null;
  const dv = heights[1]! - heights[0]!, dw = heights[2]! - heights[0]!;
  const a = (dv * (w.z - u.z) - dw * (v.z - u.z)) / det;
  const b = (dw * (v.x - u.x) - dv * (w.x - u.x)) / det;
  if (det < 0) vertices.reverse();
  return { vertices, a, b, c: heights[0]! - .015 - .04 - a * u.x - b * u.z };
}

/** Clip in plan view, carrying the weights of each ground vertex. The largest
 * height differences occur at corners of the overlap, often midway along an
 * 8 m bank edge. Lower only the vertices supporting each protruding corner. */
function clearShoulder(piece: GroundPoint[], road: Shoulder, lower: (p: Point, by: number) => void) {
  const excess = piece.map(v => v.y - road.a * v.p.x - road.b * v.p.z - road.c);
  if (Math.max(...excess) <= 0) return;
  let poly = piece.map(({ p }, i) => ({ x: p.x, z: p.z, u: i === 0 ? 1 : 0, v: i === 1 ? 1 : 0 }));
  for (let i = 0; i < 3; i++) {
    const a = road.vertices[i]!, b = road.vertices[(i + 1) % 3]!;
    const side = (p: Point) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
    const clipped: typeof poly = [];
    let prev = poly.at(-1)!, d = side(prev);
    for (const p of poly) {
      const next = side(p);
      if ((d < 0) !== (next < 0)) {
        const t = d / (d - next);
        clipped.push({ x: prev.x + t * (p.x - prev.x), z: prev.z + t * (p.z - prev.z),
          u: prev.u + t * (p.u - prev.u), v: prev.v + t * (p.v - prev.v) });
      }
      if (next >= 0) clipped.push(p);
      prev = p; d = next;
    }
    if (!clipped.length) return;
    poly = clipped;
  }
  for (const { u, v } of poly) {
    const w = 1 - u - v, rise = u * excess[0]! + v * excess[1]! + w * excess[2]!;
    if (rise <= 0) continue;
    // The weighted sum of the three drops is exactly the excess height.
    const drop = rise / (u * u + v * v + w * w);
    lower(piece[0]!.p, drop * u); lower(piece[1]!.p, drop * v); lower(piece[2]!.p, drop * w);
  }
}

/**
 * The ground of an Arcade course on its real road: a grid of `GRID` metre cells out to the field's reach, with the
 * asphalt of every stretch of road cut out exactly (urban-ground.ts), so it can neither fold over a hairpin nor rise
 * through the road. Where the ground ends (a quay's edge, a sea wall, a gorge under a bridge) each triangle is clipped
 * at the edge, found by halving along its sides, so the bank runs in a clean line rather than in 8 m steps. Each
 * triangle takes the strip's or the banks' material by where most of its corners lie.
 */
export function createArcadeGround(poses: readonly ArcadeGroundPose[], field: ArcadeGroundField, materials: ArcadeGroundMaterials): THREE.Group {
  const group = new THREE.Group(); group.name = 'Arcade ground round the real road';
  if (poses.length < 2) return group;
  const cuts = new SpatialIndex<Cut>(32);
  const shoulders = new SpatialIndex<Shoulder>(GRID);
  const edge = (pose: ArcadeGroundPose, sign: number, extra = 0): Point => ({ x: pose.x + Math.cos(pose.heading) * (pose.width + extra) * sign,
    z: pose.z - Math.sin(pose.heading) * (pose.width + extra) * sign });
  for (let i = 0; i < poses.length - 1; i++) {
    const a = poses[i]!, b = poses[i + 1]!, corners = [edge(a, -1), edge(a, 1), edge(b, 1), edge(b, -1)];
    const outer = [edge(a, -1, 1.65), edge(a, 1, 1.65), edge(b, 1, 1.65), edge(b, -1, 1.65)];
    for (const indices of [[0, 2, 1], [0, 3, 2]]) {
      const cut = roadCut(indices.map(index => corners[index]!));
      if (cut) cuts.add(cut, cut.minX - ROAD_MARGIN, cut.maxX + ROAD_MARGIN, cut.minZ - ROAD_MARGIN, cut.maxZ + ROAD_MARGIN);
      const kerb = shoulderPlane(indices.map(j => outer[j]!), indices.map(j => j < 2 ? a.y : b.y));
      if (kerb) {
        const xs = kerb.vertices.map(v => v.x), zs = kerb.vertices.map(v => v.z);
        shoulders.add(kerb, Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs));
      }
    }
  }
  // The cells within the field's reach of the road: discs round every fourth station, so the open land beyond is
  // never visited.
  const cells = new Set<number>(), span = Math.ceil((REACH + GRID) / GRID);
  const radii = Array.from({ length: 2 * span + 1 }, (_, i) => Math.floor(Math.sqrt(span * span - (i - span) ** 2)));
  let previousX = Infinity, previousZ = Infinity;
  for (let i = 0; i < poses.length; i += 4) {
    const pose = poses[i]!, cx = Math.floor(pose.x / GRID), cz = Math.floor(pose.z / GRID);
    if (cx === previousX && cz === previousZ) continue;
    const priorCenter = previousZ - cz;
    for (let dx = -span; dx <= span; dx++) {
      const x = cx + dx, radius = radii[dx + span]!, prior = radii[x - previousX + span];
      // On this scanline the preceding disc already inserted its whole interval.
      // Visit the two exposed ends in order; the set handles older overlaps.
      const before = prior === undefined ? radius : Math.min(radius, priorCenter - prior - 1);
      for (let dz = -radius; dz <= before; dz++) cells.add(cellKey(x, cz + dz));
      if (prior !== undefined) {
        const after = Math.max(-radius, priorCenter + prior + 1);
        for (let dz = after; dz <= radius; dz++) cells.add(cellKey(x, cz + dz));
      }
    }
    previousX = cx; previousZ = cz;
  }
  type Site = { sample: ReturnType<ArcadeGroundField['sample']>; drop?: number };
  type MeshPoint = Point & { site?: Site };
  const samples = new Map<string, Site>();
  const corners = new Map<number, Map<number, MeshPoint>>();
  const corner = (x: number, z: number): MeshPoint => {
    let column = corners.get(x);
    if (!column) { column = new Map(); corners.set(x, column); }
    let point = column.get(z);
    if (!point) { point = { x, z }; column.set(z, point); }
    return point;
  };
  const at = (p: MeshPoint): Site => {
    if (p.site) return p.site;
    const key = `${p.x.toFixed(4)}:${p.z.toFixed(4)}`;
    let site = samples.get(key);
    if (!site) { site = { sample: field.sample(p.x, p.z) }; samples.set(key, site); }
    p.site = site;
    return site;
  };
  const height = (p: Point): number | null => at(p).sample.height;
  const lower = (p: Point, by: number) => {
    const site = at(p);
    site.drop = Math.max(site.drop ?? 0, by);
  };
  // Where the ground ends along a side from a point with ground to one without: halved seven times (8 m / 128). A side
  // shared by two triangles gives both the same point, so the clipped edge has no cracks.
  const edges = new Map<string, { p: Point; y: number }>();
  const boundary = (inside: Point, outside: Point): { p: Point; y: number } => {
    const key = `${inside.x.toFixed(4)}:${inside.z.toFixed(4)}>${outside.x.toFixed(4)}:${outside.z.toFixed(4)}`;
    const known = edges.get(key); if (known) return known;
    let lo = inside, hi = outside, y = height(inside)!;
    for (let i = 0; i < 7; i++) {
      const mid = { x: (lo.x + hi.x) / 2, z: (lo.z + hi.z) / 2 }, h = field.heightAt(mid.x, mid.z);
      if (h === null) hi = mid; else { lo = mid; y = h; }
    }
    const edge = { p: lo, y }; edges.set(key, edge); return edge;
  };
  // The four-decimal sample site also identifies the vertex within a chunk.
  // Use the first emitted coordinates and height for that chunk, including clipped edges.
  type Batch = { local: Map<Site, number>; positions: number[]; indices: number[]; canopy: number[] };
  const batches = new Map<string, Batch>();
  for (const cell of cells) {
    const x = (Math.floor(cell / 65536) - 32768) * GRID, z = (cell % 65536 - 32768) * GRID;
    const tile = [corner(x, z), corner(x + GRID, z), corner(x + GRID, z + GRID), corner(x, z + GRID)];
    // The cuts were indexed with an extra margin. Even a cut that only touches
    // the far edge of this 8 m tile is present in its starting 32 m bucket.
    const fragments = clipGroundTile(tile, cuts.at(x, z));
    const kerbs = shoulders.at(x, z);
    for (const polygon of fragments) for (let i = 1; i < polygon.length - 1; i++) {
      const triangle = [polygon[0]!, polygon[i + 1]!, polygon[i]!]; // +Y winding
      if (Math.abs(area2(triangle)) < 1e-8) continue;
      const ys = triangle.map(height);
      if (ys.every(y => y === null)) continue;
      // The part of the triangle with ground under it, in the triangle's own winding.
      const kept: { p: Point; y: number }[] = [];
      for (let k = 0; k < 3; k++) {
        const a = triangle[k]!, b = triangle[(k + 1) % 3]!, ya = ys[k]!, yb = ys[(k + 1) % 3]!;
        if (ya !== null) kept.push({ p: a, y: ya });
        if ((ya === null) !== (yb === null)) kept.push(ya !== null ? boundary(a, b) : boundary(b, a));
      }
      for (let k = 1; k + 1 < kept.length; k++) {
        const piece = [kept[0]!, kept[k]!, kept[k + 1]!];
        if (Math.abs(area2(piece.map(v => v.p))) < 1e-8) continue;
        for (const kerb of kerbs) clearShoulder(piece, kerb, lower);
        // The strip's material where most of the piece's corners lie on the strip.
        const strips = piece.filter(v => at(v.p).sample.strip).length;
        const key = `${strips >= 2 ? 'strip' : 'bank'}:${Math.floor(x / CHUNK)}:${Math.floor(z / CHUNK)}`;
        let batch = batches.get(key);
        if (!batch) { batch = { local: new Map(), positions: [], indices: [], canopy: [] }; batches.set(key, batch); }
        for (const v of piece) {
          const site = at(v.p);
          let index = batch.local.get(site);
          if (index === undefined) {
            index = batch.local.size;
            batch.local.set(site, index);
            batch.positions.push(v.p.x, v.y, v.p.z);
            // Round twenty-five: the banks' canopy share, by the vertex's own ground. A vertex on the strip or a flat
            // side (a quay, the harbour) carries none whichever material its triangle takes, so a bank triangle with a
            // corner on flat ground thins its crowns out to that corner instead of painting them on up to the edge it
            // shares with the flat ground's triangles: a hard diagonal there (Harbor Run, the round's Codex review).
            batch.canopy.push(site.sample.strip ? 0 : terrainCanopyAt(site.sample.beyond ?? NaN));
          }
          batch.indices.push(index);
        }
      }
    }
  }
  for (const [key, { local, positions, indices, canopy: shares }] of batches) {
    // A site may lie on multiple triangles, material batches and chunk boundaries.
    for (const [site, index] of local) if (site.drop) positions[index * 3 + 1]! -= site.drop;
    const strip = key.startsWith('strip:');
    const normals = new Array<number>(positions.length).fill(0), uvs: number[] = [], colors: number[] = [], blends: number[] = [];
    const canopy: number[] = [];
    for (let i = 0; i < positions.length; i += 3) {
      const vx = positions[i]!, vz = positions[i + 2]!;
      // The strip keeps the ribbon's 6 m scan; the banks their rotated 15 m one (terrain.ts).
      if (strip) uvs.push(vx / 6, vz / 6);
      else uvs.push((vx * .9323 + vz * .3616) / 15, (-vx * .3616 + vz * .9323) / 15);
      const shade = .8 + noise(vx * .055, vz * .055) * .14 + noise(vx * .19 + 63, vz * .19 - 19) * .08;
      colors.push(shade * 1.015, shade, shade * .97);
      blends.push(.25 + noise(vx * .12 - 83, vz * .12 + 27) * .35, .12 + noise(vx * .25 + 17, vz * .25 - 91) * .76);
      // Round twenty-five: the banks' canopy beyond the verge (none on the strip's material).
      canopy.push(strip ? 0 : shares[i / 3]!);
    }
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [indices[i]! * 3, indices[i + 1]! * 3, indices[i + 2]! * 3];
      const abx = positions[b]! - positions[a]!, aby = positions[b + 1]! - positions[a + 1]!, abz = positions[b + 2]! - positions[a + 2]!;
      const acx = positions[c]! - positions[a]!, acy = positions[c + 1]! - positions[a + 1]!, acz = positions[c + 2]! - positions[a + 2]!;
      const nx = aby * acz - abz * acy, ny = abz * acx - abx * acz, nz = abx * acy - aby * acx;
      for (const v of [a, b, c]) { normals[v]! += nx; normals[v + 1]! += ny; normals[v + 2]! += nz; }
    }
    for (let v = 0; v < normals.length; v += 3) {
      const length = Math.hypot(normals[v]!, normals[v + 1]!, normals[v + 2]!) || 1;
      normals[v]! /= length; normals[v + 1]! /= length; normals[v + 2]! /= length;
    }
    const geometry = new THREE.BufferGeometry(); geometry.setIndex(indices);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('terrainBlend', new THREE.Float32BufferAttribute(blends, 2));
    geometry.setAttribute('terrainCanopy', new THREE.Float32BufferAttribute(canopy, 1));
    if (strip && materials.strip.userData.urbanPaving) {
      const distance = new Float32Array(local.size);
      const soil = materials.strip.userData.urbanPaving.soilDistance;
      for (const [site, index] of local) distance[index] = Math.min(soil, site.sample.pavingDistance ?? soil);
      geometry.setAttribute('roadDistance', new THREE.BufferAttribute(distance, 1));
    }
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, strip ? materials.strip : materials.bank);
    mesh.name = `Arcade ground ${key}`; mesh.receiveShadow = true; group.add(mesh);
  }
  return group;
}

function hash(x: number, y: number): number {
  let value = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  value = Math.imul(value ^ value >>> 13, 1274126177);
  return ((value ^ value >>> 16) >>> 0) / 4294967295;
}
function noise(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { decorateKerb } from './paving-joints';
import { decorateWorldGi } from './world-gi';
import { scannedSurface } from './surfaces';
import { isRealPicture } from './graphics';
import { decorateRealCover, REAL_COVERS } from './real/road';
import { decorateRealRail } from './rail-finish';
import { decorateThinWire } from './real/thin-wires';
import { markStaticCaster } from './real/shadows';

type RoadPose = { x: number; y: number; z: number; heading: number; width: number; p: number };

const position = (p: RoadPose, side: number, height: number) => new THREE.Vector3(
  p.x + Math.cos(p.heading) * side, p.y + height, p.z - Math.sin(p.heading) * side,
);

/** Cubic Hermite coefficients of a centripetal Catmull–Rom segment from b to c.
 * The tube asks for hundreds of arc-length and tangent samples of the same two segments. */
function wireSegment(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) {
  const interval = (p: THREE.Vector3, q: THREE.Vector3) => p.distanceToSquared(q) ** .25;
  const middle = interval(b, c), dt1 = middle < 1e-4 ? 1 : middle;
  const left = interval(a, b), right = interval(c, d);
  const dt0 = left < 1e-4 ? dt1 : left, dt2 = right < 1e-4 ? dt1 : right;
  function coordinate(axis: 'x' | 'y' | 'z') {
    const p = a[axis], q = b[axis], r = c[axis], s = d[axis];
    const start = ((q - p) / dt0 - (r - p) / (dt0 + dt1) + (r - q) / dt1) * dt1;
    const end = ((r - q) / dt1 - (s - q) / (dt1 + dt2) + (s - r) / dt2) * dt1;
    const quadratic = -3 * q + 3 * r - 2 * start - end, cubic = 2 * q - 2 * r + start + end;
    return (t: number, t2: number, t3: number) => q + start * t + quadratic * t2 + cubic * t3;
  }
  const x = coordinate('x'), y = coordinate('y'), z = coordinate('z');
  return (t: number, target: THREE.Vector3) => {
    const t2 = t * t, t3 = t2 * t;
    return target.set(x(t, t2, t3), y(t, t2, t3), z(t, t2, t3));
  };
}

class WireCurve extends THREE.Curve<THREE.Vector3> {
  private readonly first: ReturnType<typeof wireSegment>;
  private readonly second: ReturnType<typeof wireSegment>;

  constructor(start: THREE.Vector3, middle: THREE.Vector3, end: THREE.Vector3) {
    super();
    const before = start.clone().sub(middle).add(start), after = end.clone().sub(middle).add(end);
    this.first = wireSegment(before, start, middle, end);
    this.second = wireSegment(start, middle, end, after);
  }

  override getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    return t < .5 ? this.first(2 * t, target) : this.second(2 * t - 1, target);
  }
}

type Fitting = { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 };

/** Transform the repeated pole fittings straight into the route's indexed mesh. */
function mergeFittings(parts: readonly Fitting[]): THREE.BufferGeometry {
  let vertexCount = 0, indexCount = 0;
  for (const { geometry } of parts) {
    vertexCount += geometry.getAttribute('position').count;
    indexCount += geometry.index!.count;
  }
  const positions = new THREE.Float32BufferAttribute(vertexCount * 3, 3), normals = new THREE.Float32BufferAttribute(vertexCount * 3, 3);
  const uvs = new THREE.Float32BufferAttribute(vertexCount * 2, 2);
  const indices = vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
  const v = new THREE.Vector3(), normalMatrix = new THREE.Matrix3();
  let offset = 0, at = 0;
  for (const { geometry, matrix } of parts) {
    const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
    normalMatrix.getNormalMatrix(matrix);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(matrix);
      positions.setXYZ(offset + i, v.x, v.y, v.z);
      v.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix);
      normals.setXYZ(offset + i, v.x, v.y, v.z);
    }
    uvs.array.set(geometry.getAttribute('uv').array, offset * 2);
    const index = geometry.index!;
    for (let i = 0; i < index.count; i++) indices[at++] = offset + index.getX(i);
    offset += position.count;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', positions); geometry.setAttribute('normal', normals); geometry.setAttribute('uv', uvs);
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  return geometry;
}

/** The outer boundary wall: its faces beyond the road edge (m) and its foot against the road. */
const BOUNDARY_WALL = { inner: 13.6, outer: 14.05, foot: -0.08 } as const;
/** How far (m) the ground may fall below the wall's foot before a span of it is left out (it would hang in the air). */
const WALL_SUPPORT = 0.15;
/**
 * Whether the ground holds a span of the outer boundary wall from pose `a` to `b` on `side` (critique 3's E2): at both
 * ends, under both faces, the ground stands no more than WALL_SUPPORT below its foot. On a hillside falling away (the
 * Irohazaka bends) the wall, footed at the road's level 13.6 m out, hung in mid-air with the trees seen under it; there
 * the parapet at the road's edge is the road's wall. NaN or null: no ground there (beyond the hillside, a gorge).
 */
export function boundaryWallSupported(a: RoadPose, b: RoadPose, side: number,
  groundHeightAt: (x: number, z: number) => number | null): boolean {
  for (const pose of [a, b]) for (const lateral of [BOUNDARY_WALL.inner, BOUNDARY_WALL.outer]) {
    const at = position(pose, side * (pose.width + lateral), 0), ground = groundHeightAt(at.x, at.z);
    if (ground === null || !Number.isFinite(ground) || ground < pose.y + BOUNDARY_WALL.foot - WALL_SUPPORT) return false;
  }
  return true;
}

/** Roadside civil work uses the same route samples as the tarmac. */
/**
 * `boundaryWalls` (default on) may choose per progress and side, so a town can drop the walls its lots replace.
 * `groundHeightAt` (absolute ground height at a world point; NaN or null where there is none): the real picture builds
 * only the boundary wall's spans the ground holds up (boundaryWallSupported). The other pictures ignore it.
 */
export function createRoadsideInfrastructure(poses: RoadPose[], urban: boolean,
  boundaryWalls: boolean | ((p: number, side: number) => boolean) = true,
  groundHeightAt?: (x: number, z: number) => number | null): THREE.Group {
  const group = new THREE.Group(); group.name = 'Route sidewalks, retaining stone and utility service';
  const concrete = new THREE.MeshStandardMaterial({ ...scannedSurface('grey_plaster_03'), color: '#aaa9a3', roughness: 0.92, normalScale: new THREE.Vector2(0.3, 0.3) });
  // Kerb stones and walkway slabs with joints (paving-joints.ts); the poles and copings of this material keep plain concrete.
  decorateKerb(concrete);
  // Round 23: the kerb and walkway before a lit shop take its warm pool, and the night's fill (world-gi.ts).
  decorateWorldGi(concrete, { fill: 1.2, shops: 1, floor: .06, key: 'kerb-v5' });
  // The real picture: granite kerb tops and walkway flags take the rain (real/road.ts); risers and poles stay matte.
  if (isRealPicture()) decorateRealCover(concrete, REAL_COVERS.kerb);
  const stone = new THREE.MeshStandardMaterial({ ...scannedSurface('japanese_stone_wall'), color: '#b1ada2', roughness: 0.97, normalScale: new THREE.Vector2(0.7, 0.7) });
  decorateWorldGi(stone, { fill: 2.2, shops: 1, lamps: 1, floor: .04, key: 'bank-v2' });
  const metal = new THREE.MeshStandardMaterial({ color: '#4d4d45', roughness: 0.68, metalness: 0.42 });
  const ceramic = new THREE.MeshStandardMaterial({ color: '#908e85', roughness: 0.4, metalness: 0.03 });
  const cable = new THREE.MeshStandardMaterial({ color: '#222425', roughness: 0.86 });
  // Round 27 (FRAME): one world pixel across at least, unbroken far off (real/thin-wires.ts).
  if (isRealPicture()) decorateThinWire(cable, 0.012);
  const batches = new Map<THREE.Material, Fitting[]>();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, matrix: THREE.Matrix4) => {
    const parts = batches.get(material) ?? []; parts.push({ geometry, matrix }); batches.set(material, parts);
  };
  const transform = (p: RoadPose, lateral: number, up: number) => new THREE.Matrix4().compose(position(p, lateral, up),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.heading), new THREE.Vector3(1, 1, 1));

  // Continuous curb cross-sections with a beveled upper edge. The walkable
  // shoulder lies outside the native road edge and never changes its width.
  const section = (material: THREE.Material, profile: number[][], side: number, name: string,
    include: (p: RoadPose, next: RoadPose) => boolean = () => true) => {
    const segments: number[] = [];
    for (let i = 0; i + 1 < poses.length; i++) if (include(poses[i]!, poses[i + 1]!)) segments.push(i);
    if (!segments.length) return;
    const count = segments.length * (profile.length - 1) * 6;
    const vertices = new THREE.Float32BufferAttribute(count * 3, 3);
    const uvs = new THREE.Float32BufferAttribute(count * 2, 2), edges = new Float32Array(count);
    const order = side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    // The two road cross-sections share their heading across every face of this segment.
    let vertex = 0;
    for (const i of segments) {
      const a = poses[i]!, b = poses[i + 1]!;
      const cosA = Math.cos(a.heading), sinA = Math.sin(a.heading), cosB = Math.cos(b.heading), sinB = Math.sin(b.heading);
      for (let j = 0; j < profile.length - 1; j++) {
        const edge = profile[j]!, next = profile[j + 1]!;
        const v0 = edge[1]! / 2.4, v1 = (next[1]! + next[0]! - edge[0]!) / 2.4;
        for (const corner of order) {
          const atB = corner === 1 || corner === 2, pose = atB ? b : a, lip = corner >= 2 ? next : edge;
          const lateral = side * (pose.width + lip[0]!);
          vertices.setXYZ(vertex, pose.x + (atB ? cosB : cosA) * lateral, pose.y + lip[1]!, pose.z - (atB ? sinB : sinA) * lateral);
          uvs.setXY(vertex, pose.p / 2.4, corner >= 2 ? v1 : v0); edges[vertex++] = lip[0]!;
        }
      }
    }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', vertices);
    geometry.setAttribute('uv', uvs); geometry.computeVertexNormals();
    geometry.setAttribute('roadEdge', new THREE.Float32BufferAttribute(edges, 1));
    // Round 27 (ROAD), the real picture: which side of the road, for the kerb's period paint (real/road.ts).
    if (isRealPicture()) geometry.setAttribute('roadSide', new THREE.Float32BufferAttribute(new Float32Array(count).fill(side), 1));
    const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  };
  for (const side of [-1, 1]) {
    section(concrete, [[0.25, -0.04], [0.25, 0.12], [0.31, 0.18], [1.6, 0.18], [1.67, 0.1], [1.67, -0.04]], side, 'Beveled curb and sidewalk');
    const height = urban ? 1.25 : 1.85;
    const walled = (p: RoadPose) => typeof boundaryWalls === 'function' ? boundaryWalls(p.p, side) : boundaryWalls;
    const supported = isRealPicture() && groundHeightAt ? groundHeightAt : null;
    const wallRuns = (p: RoadPose, next: RoadPose) => walled(p) && (urban ? Math.floor(p.p / 24) % 5 !== 0 : Math.floor(p.p / 32) % 6 !== 0)
      && (!supported || boundaryWallSupported(p, next, side, supported));
    const { inner, outer, foot } = BOUNDARY_WALL;
    section(stone, [[inner, foot], [inner, height], [outer, height], [outer, foot]], side, 'Masonry boundary retaining wall', wallRuns);
    section(concrete, [[13.52, height], [13.52, height + 0.13], [14.13, height + 0.13], [14.13, height]], side, 'Stone wall coping', wallRuns);
  }

  // Cast-concrete utility poles, crossarms, ceramic insulators and gravity-sagged
  // service conductors put ordinary, human-scale detail against the sky.
  const poles: RoadPose[] = [];
  const pole = new THREE.CylinderGeometry(0.095, 0.19, 9.2, 10), ringShape = new THREE.CylinderGeometry(0.07, 0.095, 0.04, 8);
  const crossarm = new THREE.BoxGeometry(1.5, 0.12, 0.15), bracket = new THREE.BoxGeometry(0.15, 1.15, 0.1);
  const footrest = new THREE.BoxGeometry(0.36, 0.025, 0.035);
  let last = -Infinity;
  for (const p of poses) {
    if (p.p - last < 46) continue; last = p.p; poles.push(p);
    const lateral = -(p.width + 2.4);
    add(pole, concrete, transform(p, lateral, 4.6));
    add(crossarm, metal, transform(p, lateral, 8.5));
    add(bracket, metal, transform(p, lateral, 8.05));
    for (const arm of [-0.6, 0, 0.6]) {
      for (let ring = 0; ring < 3; ring++) add(ringShape, ceramic, transform(p, lateral + arm, 8.64 + ring * 0.055));
    }
    for (const y of [3.7, 4.0, 4.3, 4.6]) add(footrest, metal, transform(p, lateral, y));
  }
  const appendMesh = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  };
  for (const [material, parts] of batches) appendMesh(mergeFittings(parts), material);
  const wires: THREE.BufferGeometry[] = [];
  for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i]!, b = poles[i + 1]!;
    for (const arm of [-0.6, 0, 0.6]) {
      const start = position(a, -(a.width + 2.4) + arm, 8.8), end = position(b, -(b.width + 2.4) + arm, 8.8);
      const middle = start.clone().lerp(end, 0.5); middle.y -= 0.9;
      wires.push(new THREE.TubeGeometry(new WireCurve(start, middle, end), 12, 0.012, 5, false));
    }
  }
  if (wires.length) appendMesh(mergeGeometries(wires)!, cable);
  return group;
}

/** Pressed W-beam steel profile, one metre along local Z for instancing. `rolled` (the real picture) welds the profile's
 * vertices so its folds shade round, as rolled steel does, and a lamp draws a narrow highlight along the upper fold. */
export function guardrailGeometry(rolled = isRealPicture()): THREE.BufferGeometry {
  const profile = [[-0.01, -0.14], [0.045, -0.11], [-0.025, -0.035], [-0.035, 0], [-0.025, 0.035], [0.045, 0.11], [-0.01, 0.14]];
  const shape = new THREE.Shape();
  profile.forEach(([x, y], i) => i ? shape.lineTo(x!, y!) : shape.moveTo(x!, y!));
  [...profile].reverse().forEach(([x, y]) => shape.lineTo(x! + 0.007, y!)); shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 1, steps: 1, bevelEnabled: false }); geometry.translate(0, 0, -0.5);
  if (!rolled) return geometry;
  // Only the profile's sides: the instanced beams meet end to end, so their caps never show.
  const sides = geometry.groups.find(group => group.materialIndex === 1);
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = flat.getAttribute('position');
  const start = sides ? sides.start : 0, count = sides ? sides.count : position.count;
  const welded = new THREE.BufferGeometry();
  welded.setAttribute('position', new THREE.Float32BufferAttribute((position.array as Float32Array).slice(start * 3, (start + count) * 3), 3));
  welded.setAttribute('uv', new THREE.Float32BufferAttribute((flat.getAttribute('uv').array as Float32Array).slice(start * 2, (start + count) * 2), 2));
  const rolledGeometry = mergeVertices(welded, 1e-4);
  rolledGeometry.computeVertexNormals();
  geometry.dispose(); if (flat !== geometry) flat.dispose(); welded.dispose();
  return rolledGeometry;
}

/**
 * Districts whose kerb takes the pale pipe rail (歩行者防護柵) in the real picture: shopping streets, offices and
 * homes, where it keeps people off the road; the steel W-beam stays on fast and open roads (forest, park, moat,
 * harbour, the mountain climb) and on the arcade courses (no district).
 */
const PIPE_RAIL_DISTRICTS: ReadonlySet<string> = new Set(['kanda', 'town', 'nikko', 'onsen', 'residential', 'office', 'government']);
export function pedestrianRail(district: string | undefined): boolean { return district !== undefined && PIPE_RAIL_DISTRICTS.has(district); }

/** The pipe rail's two rails, one metre along local Z (the W-beam's frame: origin 0.7 m above the road): 48 mm pipes at
 * 0.8 and 0.45 m. Its post: a 60 mm pipe from the ground to a cap at 0.85 m, centred as the W-beam's post (0.43 m). */
export function pedestrianRailGeometry(): THREE.BufferGeometry {
  const pipe = (y: number) => new THREE.CylinderGeometry(.024, .024, 1, 7, 1, true).rotateX(Math.PI / 2).translate(0, y, 0);
  const parts = [pipe(.1), pipe(-.25)];
  const geometry = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return geometry;
}
export function pedestrianPostGeometry(): THREE.BufferGeometry {
  const post = new THREE.CylinderGeometry(.03, .03, .84, 7, 1, true);
  const cap = new THREE.SphereGeometry(.032, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, .42, 0);
  const geometry = mergeGeometries([post.toNonIndexed(), cap.toNonIndexed()])!;
  post.dispose(); cap.dispose();
  return geometry;
}

/**
 * The real picture's pedestrian pipe rails (round 27, ROAD): the shopping streets' pale painted rail on the kerb where
 * the W-beam stood, posts every 2.5 m. Visual only, as the W-beam: the road's collision is unchanged, so the rail runs
 * on without gaps at shop doors or crossings (a gap would show a way off the road the cars cannot take). `finish`
 * adds the world's lighting decorators (the W-beam's). Filled between begin() and end(), allocating nothing.
 *
 * Round 27 (fourth pass): static shadow casters. As moving casters they were two draws of the moving sun-shadow map
 * every frame (FRAME); now the world holds its window and refills it only when the window steps (every 100 m of
 * travel) or the course changes, so the cached static map takes them and redraws only when a refill changes the
 * runs inside the light's box.
 */
export class PedestrianRails {
  readonly material = new THREE.MeshStandardMaterial({ color: '#cfccc2', roughness: .45, metalness: 0 });
  readonly rails: THREE.InstancedMesh;
  readonly posts: THREE.InstancedMesh;
  private railCount = 0; private postCount = 0;
  private heldCourse: object | null = null; private heldKey = NaN; private filling = false;
  private readonly scratch = new THREE.Object3D();
  constructor(capacity: number, finish: (material: THREE.MeshStandardMaterial) => void) {
    finish(this.material);
    decorateRealRail(this.material, 'paint');
    this.rails = new THREE.InstancedMesh(pedestrianRailGeometry(), this.material, capacity);
    this.posts = new THREE.InstancedMesh(pedestrianPostGeometry(), this.material, capacity * 2);
    for (const mesh of [this.rails, this.posts]) {
      mesh.name = 'Pedestrian pipe rails'; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
      mesh.count = 0; mesh.visible = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      markStaticCaster(mesh);
    }
  }
  /**
   * Starts a fill when the held window (course, key) has moved, and says whether it did; add() and end() do nothing on
   * a frame that keeps the window. Without a course and key every call refills.
   */
  begin(course: object | null = null, key = NaN): boolean {
    this.filling = course === null || Number.isNaN(key) || course !== this.heldCourse || key !== this.heldKey;
    this.heldCourse = course; this.heldKey = key;
    if (this.filling) this.railCount = this.postCount = 0;
    return this.filling;
  }
  /** One 5 m run from start to end (points at rail height, 0.7 m above the road), its posts at start and halfway. */
  add(start: THREE.Vector3, end: THREE.Vector3, heading: number): void {
    if (!this.filling || this.railCount >= this.rails.instanceMatrix.count) return;
    const s = this.scratch;
    s.position.copy(start).lerp(end, .5); s.lookAt(end); s.scale.set(1, 1, start.distanceTo(end));
    s.updateMatrix(); this.rails.setMatrixAt(this.railCount++, s.matrix);
    s.rotation.set(0, heading, 0); s.scale.set(1, 1, 1);
    for (let k = 0; k < 2; k++) {
      s.position.copy(start).lerp(end, .5 * k); s.position.y -= .27;
      s.updateMatrix(); this.posts.setMatrixAt(this.postCount++, s.matrix);
    }
  }
  end(): void {
    if (!this.filling) return;
    this.filling = false;
    this.rails.count = this.railCount; this.posts.count = this.postCount;
    this.rails.visible = this.railCount > 0; this.posts.visible = this.postCount > 0;
    this.rails.instanceMatrix.needsUpdate = this.posts.instanceMatrix.needsUpdate = true;
  }
}

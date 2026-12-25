import * as THREE from 'three';
import { isRealPicture } from '../graphics';
import { groundTuft } from './nature-ground';
import { GROUND, natureMaterials } from './nature-trees';

/**
 * The water's edges (round 27, NATURE; coordinator pass 2 item 5). The period city lays its ponds, moats and canals as
 * flat strips of its water material, edge to edge with the bank or the wall foot, nothing growing at them: Nara's
 * Sarusawa pond read as a sheet of glass laid on the park. Here every edge of the water (the edges of its triangles no
 * other triangle shares) takes, in clumps a few metres long, reeds standing in the shallows just inside it (tall grass
 * tufts, gold in autumn) and floating lily pads farther out (a notched leaf drawn in its shader, waxy dark green,
 * yellowing and browning in autumn), none in the middle of the water. Static per course; real picture only.
 *
 * Review (round 27): the city draws the harbour, the sea wall's water, its rivers and Nikko's gorge with the same
 * material, so only the shores `pondShore` accepts are planted: the edges of the moats' and ponds' water along the
 * road (not the seams where a run's water goes on into a cell not streamed in) and the long sides of the canals.
 */
/** Floats per pad or reed: x, y, z, yaw, size (pad radius or reed height), r, g, b. */
export const POND_STRIDE = 8;
const STEP = .8;
/** The instanced buffers' sizes: the plan never holds more, and a draw never asks for more. */
export const PAD_CAP = 4000, REED_CAP = 4000;

/** Whether the water edge from (ax, az) to (bx, bz) is a shore to plant. */
export type PondShore = (ax: number, az: number, bx: number, bz: number) => boolean;
type PlantClear = (x: number, z: number, radius: number) => boolean;
const REED_WIDTH = .9;
interface ShorePose { readonly p: number; readonly x: number; readonly z: number; readonly heading: number }
interface ShoreCanal { readonly points: readonly (readonly [number, number])[]; readonly width: number }
/** The districts whose water is a pond or a moat (the harbour, the sea wall, a river crossing and a gorge are not). */
const SHORE_DISTRICTS: ReadonlySet<string> = new Set(['moat', 'pond']);
/** How far from the road (m) a pond's or moat's water can lie, and the lookup's cell. */
const SHORE_REACH = 60, SHORE_CELL = 25;

/**
 * The shores of a course (`poses` its road, `districtAt` what lies each side, `canals` its canals' centre lines): an edge
 * along a canal (within its width) is a shore along the canal's run, never across it (a seam between its pieces or an
 * end under the road); elsewhere an edge is a shore where the nearest stretch of road has a moat or a pond on that side,
 * unless it runs across the road's direction where the same water goes on both ways (a cell's seam).
 */
export function pondShore(poses: readonly ShorePose[], districtAt: ((p: number, side: -1 | 1) => string) | null, canals: readonly ShoreCanal[] = []): PondShore {
  const cells = new Map<string, number[]>();
  poses.forEach((pose, i) => {
    const key = `${Math.floor(pose.x / SHORE_CELL)},${Math.floor(pose.z / SHORE_CELL)}`;
    const list = cells.get(key); if (list) list.push(i); else cells.set(key, [i]);
  });
  return (ax, az, bx, bz) => {
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, length = Math.hypot(bx - ax, bz - az) || 1, ex = (bx - ax) / length, ez = (bz - az) / length;
    for (const canal of canals) for (let i = 1; i < canal.points.length; i++) {
      const [cx, cz] = canal.points[i - 1]!, [dx, dz] = canal.points[i]!, run = Math.hypot(dx - cx, dz - cz) || 1, ux = (dx - cx) / run, uz = (dz - cz) / run;
      const along = (mx - cx) * ux + (mz - cz) * uz, across = Math.abs((mx - cx) * uz - (mz - cz) * ux);
      if (along < -2 || along > run + 2 || across > canal.width / 2 + 1) continue;
      return Math.abs(ex * ux + ez * uz) > .7;
    }
    if (!districtAt) return false;
    // The nearest pose within reach.
    let best = -1, bestD = SHORE_REACH * SHORE_REACH;
    const gx = Math.floor(mx / SHORE_CELL), gz = Math.floor(mz / SHORE_CELL), span = Math.ceil(SHORE_REACH / SHORE_CELL);
    for (let i = -span; i <= span; i++) for (let j = -span; j <= span; j++) {
      const list = cells.get(`${gx + i},${gz + j}`);
      if (list) for (const k of list) { const pose = poses[k]!, d = (pose.x - mx) ** 2 + (pose.z - mz) ** 2; if (d < bestD) { bestD = d; best = k; } }
    }
    if (best < 0) return false;
    const pose = poses[best]!, side = (mx - pose.x) * Math.cos(pose.heading) - (mz - pose.z) * Math.sin(pose.heading) < 0 ? -1 : 1;
    // At a run's very end the nearest pose may already be past it: the water's district a few metres either way.
    const before = districtAt(pose.p - 4, side), after = districtAt(pose.p + 4, side), here = districtAt(pose.p, side);
    const district = SHORE_DISTRICTS.has(here) ? here : SHORE_DISTRICTS.has(before) ? before : after;
    if (!SHORE_DISTRICTS.has(district)) return false;
    // Across the road's direction ((cos, -sin) is across; along is (sin, cos)): a seam where the water goes on both ways.
    const acrossRoad = Math.abs(ex * Math.sin(pose.heading) + ez * Math.cos(pose.heading)) < .5;
    return !(acrossRoad && before === district && after === district);
  };
}

function hash(a: number, b: number, c: number): number {
  let h = Math.imul(Math.round(a * 10) | 0, 374761393) ^ Math.imul(Math.round(b * 10) | 0, 668265263) ^ Math.imul(c | 0, 1274126177);
  h = Math.imul(h ^ h >>> 13, 1103515245);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
/** A smooth clump field over the plane (value noise on a `size` metre lattice). */
function clump(x: number, z: number, size: number, seed: number): number {
  const gx = x / size, gz = z / size, x0 = Math.floor(gx), z0 = Math.floor(gz), fx = gx - x0, fz = gz - z0;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const v = (i: number, j: number) => hash(x0 + i, z0 + j, seed);
  return (v(0, 0) * (1 - sx) + v(1, 0) * sx) * (1 - sz) + (v(0, 1) * (1 - sx) + v(1, 1) * sx) * sz;
}

/**
 * Plans the edge planting of water triangles (world positions, three vertices a triangle, flattened). Returns the pads
 * and the reeds, at most PAD_CAP and REED_CAP of them. `autumn` turns the pads and reeds; `shore` picks the edges planted
 * (all of them when absent).
 */
export function planPondEdges(triangles: Float32Array, autumn: boolean, shore?: PondShore, clear?: PlantClear): { pads: Float32Array; reeds: Float32Array } {
  const key = (i: number) => `${Math.round(triangles[i]! * 50)},${Math.round(triangles[i + 2]! * 50)}`;
  // Each edge (unordered) with its count and its triangle's third vertex.
  const edges = new Map<string, { a: number; b: number; c: number; n: number }>();
  for (let t = 0; t + 9 <= triangles.length; t += 9) {
    for (let e = 0; e < 3; e++) {
      const a = t + e * 3, b = t + (e + 1) % 3 * 3, c = t + (e + 2) % 3 * 3;
      const ka = key(a), kb = key(b), k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      const known = edges.get(k);
      if (known) known.n++; else edges.set(k, { a, b, c, n: 1 });
    }
  }
  const pads: number[] = [], reeds: number[] = [], colour = new THREE.Color();
  for (const { a, b, c, n } of edges.values()) {
    if (n !== 1) continue;
    const ax = triangles[a]!, az = triangles[a + 2]!, bx = triangles[b]!, bz = triangles[b + 2]!, y = triangles[a + 1]!;
    const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
    if (length < .2 || (shore && !shore(ax, az, bx, bz))) continue;
    // Space each clump along the bank. Its depth is measured independently,
    // inward towards the third vertex, so the scatter cannot strand reeds on land.
    const tx = dx / length, tz = dz / length;
    const cx = triangles[c]! - ax, cz = triangles[c + 2]! - az;
    const depth = cz * tx - cx * tz, room = Math.abs(depth);
    if (room < .05) continue;
    const nx = -tz * Math.sign(depth), nz = tx * Math.sign(depth);
    // Some stretches follow the local road grade. Sample the actual plane
    // under each stem instead of floating the entire clump at one end's height.
    const grade = (triangles[b + 1]! - y) / length;
    const crossGrade = (triangles[c + 1]! - y - grade * (cx * tx + cz * tz)) / room;
    for (let s = STEP * hash(ax, az, 3); s < length; s += STEP) {
      const x = ax + dx * s / length, z = az + dz * s / length;
      // Clumps of reeds some 6 m long, beds of pads some 9 m, each along part of the shore.
      if (clump(x, z, 6, 11) > .55) {
        for (let k = 0; k < 3 && reeds.length / POND_STRIDE < REED_CAP; k++) {
          const r1 = hash(x, z, 20 + k), r2 = hash(x, z, 30 + k), r3 = hash(x, z, 40 + k), inward = .05 + .55 * r1;
          if (inward > room) continue;
          const along = THREE.MathUtils.clamp(s + (r2 - .5) * STEP, 0, length);
          const px = ax + tx * along + nx * inward, pz = az + tz * along + nz * inward;
          if (clear && !clear(px, pz, REED_WIDTH / 2)) continue;
          colour.set(autumn ? (r3 < .5 ? '#d8c08a' : '#b89a62') : (r3 < .5 ? '#a8b888' : '#c8c8a0'));
          reeds.push(px, y + grade * along + crossGrade * inward, pz, r2 * Math.PI * 2, 1.1 + .8 * r3, colour.r, colour.g, colour.b);
        }
      }
      if (clump(x, z, 9, 17) > .5) {
        for (let k = 0; k < 4 && pads.length / POND_STRIDE < PAD_CAP; k++) {
          const r1 = hash(x, z, 50 + k), r2 = hash(x, z, 60 + k), r3 = hash(x, z, 70 + k), inward = .5 + 3.2 * r1 * r1;
          if (inward > room - .3) continue;
          const radius = .2 + .22 * r3;
          if (length < 2 * radius) continue;
          const along = THREE.MathUtils.clamp(s + (r2 - .5) * STEP, radius, length - radius);
          const px = ax + tx * along + nx * inward, pz = az + tz * along + nz * inward;
          if (clear && !clear(px, pz, radius)) continue;
          colour.set(!autumn || r3 < .45 ? '#2c4a22' : r3 < .7 ? '#56602a' : r3 < .88 ? '#806a2c' : '#6a3c20');
          pads.push(px, y + grade * along + crossGrade * inward + .015, pz, r2 * Math.PI * 2, radius, colour.r, colour.g, colour.b);
        }
      }
    }
  }
  return { pads: new Float32Array(pads), reeds: new Float32Array(reeds) };
}

/** A lily pad: a flat round leaf with its notch (drawn in the shader on a unit quad, uv -1..1). */
function padMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .55, metalness: 0 });
  material.name = 'r27-lily-pad';
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPad;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvPad = uv * 2. - 1.;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPad;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    float r = length(vPad), a = atan(vPad.y, vPad.x);
    // The round leaf, its notch a narrow wedge to its stalk at the middle.
    if (r > 1. || (abs(a) < .22 && r > .06)) discard;
    // Veins from the middle, a paler rim where the leaf turns up, a darker, wetter middle.
    float vein = smoothstep(.9, 1., abs(cos(a * 9.)));
    diffuseColor.rgb *= (.8 + .25 * vein * smoothstep(.15, .5, r)) * mix(.85, 1.15, smoothstep(.85, 1., r));
  }`);
  };
  material.customProgramCacheKey = () => 'r27-lily-pad-v1';
  return material;
}

// The water meshes' signature (their count and ids), gathered without allocating.
let signatureWater: THREE.Material | null = null, signatureSum = 0;
const signatureVisit = (object: THREE.Object3D) => {
  const mesh = object as THREE.Mesh;
  if (!mesh.isMesh) return;
  if (mesh.material === signatureWater || (Array.isArray(mesh.material) && mesh.material.includes(signatureWater!))) signatureSum += 1 + mesh.id * 7919;
};

/**
 * The reeds and lily pads, two instanced draws culled by the bounds of what they hold: a city keeps cells streamed in
 * far from the camera (a fresh page keeps those of the race before), and their edges are not drawn out of view. One per
 * world (review, round 27: a module's planting outlived its world and walked the dead city's graph).
 */
export class PondEdges {
  readonly group = new THREE.Group();
  private pads: THREE.InstancedMesh | null = null;
  private reeds: THREE.InstancedMesh | null = null;
  /** The course's water: the city's group, its water material, the season, the shores, the meshes last planted round. */
  private site: { root: THREE.Object3D; water: THREE.Material; autumn: boolean; shore?: PondShore; clear?: PlantClear; signature: number; frame: number } | null = null;

  constructor() { this.group.name = 'Round 27 pond edges'; }

  /**
   * Real picture only: the course's water for the reeds and lily pads (once a course, after the city is set): the city's
   * group `city` (its cells stream in and out, `update` follows them), its water material, the season, the shores. The
   * planting's own group joins `scene`. No water: none.
   */
  plant(scene: THREE.Object3D, city: THREE.Object3D, water: THREE.Material | undefined, autumn: boolean, shore?: PondShore, clear?: PlantClear): void {
    if (!isRealPicture()) return;
    if (this.group.parent !== scene) scene.add(this.group);
    this.site = water ? { root: city, water, autumn, shore, clear, signature: -1, frame: -1 } : null;
    if (!this.site) this.build({ pads: new Float32Array(0), reeds: new Float32Array(0) });
    this.update();
  }

  /**
   * Once a frame: every 15th, if the city's water meshes shown changed (a cell built, dropped, shown or hidden), plants
   * their edges anew (the edges are found across cells, so a seam between two cells' water takes nothing once both are
   * in). Only shown water counts (sixth pass, FRAME's trace): a world rebuilt on a running page keeps the cells it
   * streamed earlier, hidden; their water made seams of the shores in view, and the rebuilt world drew 11,304 triangles
   * fewer than a fresh one at tokyo:1:0.6.
   */
  update(): void {
    const site = this.site;
    if (!site || ++site.frame % 15) return;
    signatureWater = site.water; signatureSum = 0;
    site.root.traverseVisible(signatureVisit);
    signatureWater = null;
    if (signatureSum === site.signature) return;
    site.signature = signatureSum;
    this.build(planPondEdges(waterTriangles(site.root, site.water), site.autumn, site.shore, site.clear));
  }

  build(plan: { pads: Float32Array; reeds: Float32Array }): void {
    if (!this.pads) {
      const quad = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
      this.pads = new THREE.InstancedMesh(quad, padMaterial(), PAD_CAP);
      this.pads.name = 'Pond lily pads';
      const { foliage, depth } = natureMaterials('ground');
      this.reeds = new THREE.InstancedMesh(groundTuft([GROUND.grass[0], GROUND.grass[1], GROUND.grass[3]]), foliage, REED_CAP);
      this.reeds.name = 'Pond reeds'; this.reeds.customDepthMaterial = depth;
      for (const mesh of [this.pads, this.reeds]) {
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count * 3), 3);
        mesh.castShadow = false; mesh.receiveShadow = true;
        this.group.add(mesh);
      }
    }
    const matrix = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), scale = new THREE.Vector3(), colour = new THREE.Color();
    for (const [mesh, list, reed] of [[this.pads!, plan.pads, false], [this.reeds!, plan.reeds, true]] as const) {
      // Never more than the buffers hold (a draw asking for more is refused, and every pad or reed would vanish).
      const n = Math.min(list.length / POND_STRIDE, mesh.instanceMatrix.count);
      for (let i = 0; i < n; i++) {
        const o = i * POND_STRIDE, size = list[o + 4]!;
        q.setFromAxisAngle(up, list[o + 3]!);
        scale.set(reed ? REED_WIDTH : size, reed ? size : 1, reed ? REED_WIDTH : size);
        mesh.setMatrixAt(i, matrix.compose(at.set(list[o]!, list[o + 1]!, list[o + 2]!), q, scale));
        mesh.setColorAt(i, colour.setRGB(list[o + 5]!, list[o + 6]!, list[o + 7]!));
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }
}

/** The water triangles (world positions) of every shown mesh under `root` drawn with `water` (a hidden cell's are not). */
export function waterTriangles(root: THREE.Object3D, water: THREE.Material): Float32Array {
  const out: number[] = [], v = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverseVisible(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || !mesh.geometry) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    if (!materials.includes(water)) return;
    const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.getIndex();
    if (!position) return;
    const count = index ? index.count : position.count;
    const ranges = Array.isArray(mesh.material)
      ? mesh.geometry.groups.filter(g => (mesh.material as THREE.Material[])[g.materialIndex ?? 0] === water).map(g => [g.start, Math.min(count, g.start + g.count)] as const)
      : [[0, count] as const];
    for (const [from, to] of ranges) for (let i = from; i < to; i++) {
      v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
      out.push(v.x, v.y, v.z);
    }
  });
  return new Float32Array(out);
}

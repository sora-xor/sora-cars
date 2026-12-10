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
 */
/** Floats per pad or reed: x, y, z, yaw, size (pad radius or reed height), r, g, b. */
export const POND_STRIDE = 8;
const STEP = .8;
const PAD_CAP = 4000, REED_CAP = 4000;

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
 * and the reeds. `autumn` turns the pads and reeds.
 */
export function planPondEdges(triangles: Float32Array, autumn: boolean): { pads: Float32Array; reeds: Float32Array } {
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
    if (length < .2) continue;
    // Inward: toward the triangle's third vertex.
    let nx = -dz / length, nz = dx / length;
    if ((triangles[c]! - ax) * nx + (triangles[c + 2]! - az) * nz < 0) { nx = -nx; nz = -nz; }
    // How far in the triangle reaches from this edge (no pad past the water's other side).
    const room = Math.abs((triangles[c]! - ax) * nx + (triangles[c + 2]! - az) * nz);
    for (let s = STEP * hash(ax, az, 3); s < length; s += STEP) {
      const x = ax + dx * s / length, z = az + dz * s / length;
      // Clumps of reeds some 6 m long, beds of pads some 9 m, each along part of the shore.
      if (clump(x, z, 6, 11) > .55 && reeds.length / POND_STRIDE < REED_CAP) {
        for (let k = 0; k < 3; k++) {
          const r1 = hash(x, z, 20 + k), r2 = hash(x, z, 30 + k), r3 = hash(x, z, 40 + k), inward = .05 + .55 * r1;
          if (inward > room) continue;
          colour.set(autumn ? (r3 < .5 ? '#d8c08a' : '#b89a62') : (r3 < .5 ? '#a8b888' : '#c8c8a0'));
          reeds.push(x + nx * inward + (r2 - .5) * dz / length * STEP, y, z + nz * inward - (r2 - .5) * dx / length * STEP,
            r2 * Math.PI * 2, 1.1 + .8 * r3, colour.r, colour.g, colour.b);
        }
      }
      if (clump(x, z, 9, 17) > .5 && pads.length / POND_STRIDE < PAD_CAP) {
        for (let k = 0; k < 4; k++) {
          const r1 = hash(x, z, 50 + k), r2 = hash(x, z, 60 + k), r3 = hash(x, z, 70 + k), inward = .5 + 3.2 * r1 * r1;
          if (inward > room - .3) continue;
          colour.set(!autumn || r3 < .45 ? '#2c4a22' : r3 < .7 ? '#56602a' : r3 < .88 ? '#806a2c' : '#6a3c20');
          pads.push(x + nx * inward + (r2 - .5) * dz / length * STEP, y + .015, z + nz * inward - (r2 - .5) * dx / length * STEP,
            r2 * Math.PI * 2, .2 + .22 * r3, colour.r, colour.g, colour.b);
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

/**
 * The reeds and lily pads, two instanced draws culled by the bounds of what they hold: a city keeps cells streamed in
 * far from the camera (a fresh page keeps those of the race before), and their edges are not drawn out of view.
 */
export class PondEdges {
  readonly group = new THREE.Group();
  private pads: THREE.InstancedMesh | null = null;
  private reeds: THREE.InstancedMesh | null = null;

  constructor() { this.group.name = 'Round 27 pond edges'; }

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
      const n = list.length / POND_STRIDE;
      for (let i = 0; i < n; i++) {
        const o = i * POND_STRIDE, size = list[o + 4]!;
        q.setFromAxisAngle(up, list[o + 3]!);
        scale.set(reed ? .9 : size, reed ? size : 1, reed ? .9 : size);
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

let edges: PondEdges | null = null;
/** The course's water: the city's group, its water material, the season, and the water meshes last planted round. */
let site: { root: THREE.Object3D; water: THREE.Material; autumn: boolean; signature: number; frame: number } | null = null;

// The water meshes' signature (their count and ids), gathered without allocating.
let signatureWater: THREE.Material | null = null, signatureSum = 0;
const signatureVisit = (object: THREE.Object3D) => {
  const mesh = object as THREE.Mesh;
  if (!mesh.isMesh) return;
  if (mesh.material === signatureWater || (Array.isArray(mesh.material) && mesh.material.includes(signatureWater!))) signatureSum += 1 + mesh.id * 7919;
};

/** The water triangles (world positions) of every mesh under `root` drawn with `water`. */
export function waterTriangles(root: THREE.Object3D, water: THREE.Material): Float32Array {
  const out: number[] = [], v = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse(object => {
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

/**
 * Real picture only: the course's water for the reeds and lily pads (once a course, after the city is set): the city's
 * group `city` (its cells stream in and out, `updateRealPondEdges` follows them), its water material, the season. The
 * planting's own group joins `scene`. No water: none.
 */
export function plantRealPondEdges(scene: THREE.Object3D, city: THREE.Object3D, water: THREE.Material | undefined, autumn: boolean): void {
  if (!isRealPicture()) return;
  edges ??= new PondEdges();
  if (edges.group.parent !== scene) scene.add(edges.group);
  site = water ? { root: city, water, autumn, signature: -1, frame: -1 } : null;
  if (!site) edges.build({ pads: new Float32Array(0), reeds: new Float32Array(0) });
  updateRealPondEdges();
}

/**
 * Once a frame: every 15th, if the city's water meshes changed (a cell built or dropped), plants their edges anew
 * (the edges are found across cells, so a seam between two cells' water takes nothing once both are in).
 */
export function updateRealPondEdges(): void {
  if (!site || !edges || ++site.frame % 15) return;
  signatureWater = site.water; signatureSum = 0;
  site.root.traverse(signatureVisit);
  if (signatureSum === site.signature) return;
  site.signature = signatureSum;
  edges.build(planPondEdges(waterTriangles(site.root, site.water), site.autumn));
}

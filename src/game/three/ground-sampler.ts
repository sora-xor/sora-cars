import * as THREE from 'three';

const CELL_SIZE = 32;
const EDGE_TOLERANCE = 1e-7;
const enum Field { OriginX, OriginZ, Ux, Uz, Vx, Vz, Denominator, HeightA, HeightB, HeightC, Stride }

/** Index the actual static ground triangles once. Decorative foundations sample
 * this surface rather than a different approximation of nearby road grades.
 * Null means a clipped road opening or a point outside the emitted terrain.
 * With a height hint, pick the nearest deck at a crossing. Foundations
 * without a hint continue to use the highest surface.
 */
export function createGroundHeightSampler(ground: THREE.Object3D): (x: number, z: number, nearY?: number) => number | null {
  const meshes: THREE.Mesh[] = [];
  let triangleCount = 0;
  ground.updateWorldMatrix(true, true);
  ground.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const geometry = object.geometry, position = geometry.getAttribute('position');
    if (!position) return;
    meshes.push(object);
    triangleCount += Math.floor((geometry.index?.count ?? position.count) / 3);
  });

  // Each cell contains half-open runs of consecutive triangle records in mesh order.
  const cells = new Map<number, Map<number, number[]>>();
  let data = new Float64Array(triangleCount * Field.Stride), used = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const mesh of meshes) {
    const geometry = mesh.geometry, position = geometry.getAttribute('position'), indices = geometry.index;
    const count = indices?.count ?? position.count;
    // Shared indexed vertices need their world transform only once per mesh.
    const world = indices && position.count < count ? new Float64Array(position.count * 3) : null;
    if (world) {
      for (let i = 0; i < position.count; i++) {
        a.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray(world, i * 3);
      }
    }
    const readVertex = (out: THREE.Vector3, i: number) => {
      const vertex = indices ? indices.getX(i) : i;
      if (world) out.fromArray(world, vertex * 3);
      else out.fromBufferAttribute(position, vertex).applyMatrix4(mesh.matrixWorld);
    };
    for (let i = 0; i + 2 < count; i += 3) {
      readVertex(a, i); readVertex(b, i + 1); readVertex(c, i + 2);
      const ux = b.z - c.z, uz = c.x - b.x, vx = c.z - a.z, vz = a.x - c.x;
      const denominator = ux * vz + uz * (a.z - c.z);
      if (!Number.isFinite(denominator) || Math.abs(denominator) < 1e-10) continue;
      const start = used;
      data[start + Field.OriginX] = c.x; data[start + Field.OriginZ] = c.z;
      data[start + Field.Ux] = ux; data[start + Field.Uz] = uz;
      data[start + Field.Vx] = vx; data[start + Field.Vz] = vz;
      data[start + Field.Denominator] = denominator;
      data[start + Field.HeightA] = a.y; data[start + Field.HeightB] = b.y; data[start + Field.HeightC] = c.y;
      used += Field.Stride;

      const minX = Math.floor(Math.min(a.x, b.x, c.x) / CELL_SIZE), maxX = Math.floor(Math.max(a.x, b.x, c.x) / CELL_SIZE);
      const minZ = Math.floor(Math.min(a.z, b.z, c.z) / CELL_SIZE), maxZ = Math.floor(Math.max(a.z, b.z, c.z) / CELL_SIZE);
      for (let x = minX; x <= maxX; x++) {
        let column = cells.get(x);
        if (!column) cells.set(x, column = new Map());
        for (let z = minZ; z <= maxZ; z++) {
          const runs = column.get(z);
          if (!runs) column.set(z, [start, used]);
          else if (runs[runs.length - 1] === start) runs[runs.length - 1] = used;
          else runs.push(start, used);
        }
      }
    }
  }
  if (used < data.length / 2) data = data.slice(0, used);

  return (x, z, nearY) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const runs = cells.get(Math.floor(x / CELL_SIZE))?.get(Math.floor(z / CELL_SIZE));
    if (!runs) return null;
    let height: number | null = null;
    for (let run = 0; run < runs.length; run += 2) {
      const end = runs[run + 1]!;
      for (let t = runs[run]!; t < end; t += Field.Stride) {
        const dx = x - data[t + Field.OriginX]!, dz = z - data[t + Field.OriginZ]!;
        const u = (data[t + Field.Ux]! * dx + data[t + Field.Uz]! * dz) / data[t + Field.Denominator]!;
        if (u < -EDGE_TOLERANCE) continue;
        const v = (data[t + Field.Vx]! * dx + data[t + Field.Vz]! * dz) / data[t + Field.Denominator]!;
        if (v < -EDGE_TOLERANCE || u + v > 1 + EDGE_TOLERANCE) continue;
        const y = u * data[t + Field.HeightA]! + v * data[t + Field.HeightB]! + (1 - u - v) * data[t + Field.HeightC]!;
        if (height === null || (nearY === undefined ? y > height : Math.abs(y - nearY) < Math.abs(height - nearY))) height = y;
      }
    }
    return height;
  };
}

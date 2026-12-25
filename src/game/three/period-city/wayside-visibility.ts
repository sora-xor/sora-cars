import * as THREE from 'three';
import { streetTriangles } from './street-detail';
import type { RoadModel } from './roads-plan';

// Rigid, opaque, repeated street fittings only. Moving or compacted rows
// cannot use bounds tied to their original instance slots.
const rigidRows = new Set<RoadModel>(['lantern', 'chochin', 'tsukimi', 'tsubaki', 'degoshi', 'ranma', 'tsutsuji', 'ryokan']);
type Placement = { matrix: THREE.Matrix4; paint?: string };

/** A draw can trim its tail in each view. Put the far end of the block
 * first so passing the shops actually removes them from a forward draw.
 * Keep neighbouring fittings and paired lamps in their original order.
 * The boxes are only needed here, before the first upload. */
export function placeWaysideInstances(name: RoadModel, mesh: THREE.InstancedMesh, placements: readonly Placement[], heading: number) {
  const { geometry, material } = mesh;
  const place = (p: Placement, i: number) => {
    mesh.setMatrixAt(i, p.matrix);
    if (p.paint) mesh.setColorAt(i, new THREE.Color(p.paint));
  };
  if (placements.length < 2 || !rigidRows.has(name) || !geometry.attributes.position ||
      Array.isArray(material) || material.transparent || !material.depthWrite || !material.depthTest) {
    placements.forEach(place);
    return;
  }
  // Sphere union depends on order. Keep Three's original sphere for the
  // draw sort, sun cache and other users of the whole block.
  placements.forEach((p, i) => mesh.setMatrixAt(i, p.matrix));
  mesh.computeBoundingSphere();
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const x = Math.sin(heading), z = Math.cos(heading);
  const bounds = new THREE.Box3();
  const row: { placement: Placement; end: number }[] = [];
  for (const placement of placements) {
    bounds.copy(geometry.boundingBox!).applyMatrix4(placement.matrix);
    const { min, max } = bounds;
    const start = x * (x < 0 ? max.x : min.x) + z * (z < 0 ? max.z : min.z);
    const end = x * (x < 0 ? min.x : max.x) + z * (z < 0 ? min.z : max.z);
    let i = row.length;
    while (i && row[i - 1]!.end + 3 < start) --i;
    row.splice(i, 0, { placement, end });
  }
  row.forEach(({ placement }, i) => place(placement, i));
}

// Fascia and roof planes are separate meshes. Their small fittings can go
// first. Paper frames remain in fixed slots for the sun-shadow cache,
// with the shared detail ranges simplifying each draw at a distance.
const reach: Partial<Record<RoadModel, number>> = {
  nokigawara: 94, udegi: 104, hijiki: 92, momijibachi: 82,
  kouran: Infinity, marumado: Infinity,
};

export type WaysideVisit = (eye: THREE.Vector3, view?: THREE.Frustum, zoom?: number, player?: THREE.Vector3, cockpit?: boolean) => number;

/** Compact the visible instances into the existing draw. The sphere used
 * by Three must always enclose the full batch, even after a reverse or cut.
 * Return omitted triangles so chunk accounting still includes the full
 * build cost and the frame reports the actual draw. */
export function waysideVisibility(name: RoadModel, mesh: THREE.InstancedMesh, origin: THREE.Vector3): WaysideVisit | undefined {
  const distance = reach[name];
  if (distance === undefined || !mesh.geometry.attributes.position) return;
  const count = mesh.count;
  const triangles = streetTriangles(mesh.geometry);
  mesh.computeBoundingSphere();
  const matrix = new THREE.Matrix4();
  const bounds = Array.from({ length: count }, (_, i) => {
    mesh.getMatrixAt(i, matrix);
    const sphere = mesh.geometry.boundingSphere!.clone().applyMatrix4(matrix);
    sphere.center.add(origin);
    sphere.radius += 2; // generous margin for shadows and edge reflections
    return sphere;
  });
  const slots = Int32Array.from({ length: count }, (_, i) => i);
  const matrixData = mesh.instanceMatrix.array.slice(), colours = mesh.instanceColor?.array.slice();
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
  return (eye, view, zoom = 1, player = eye, cockpit = false) => {
    const limit = distance * zoom;
    let shown = 0, dirty = false;
    for (let i = 0; i < count; i++) {
      const sphere = bounds[i]!;
      const d2 = sphere.center.distanceToSquared(eye);
      // Include the car probe's 24 m neighbourhood even on a trackside
      // camera. The wide rear camera reaches 80 m forward to either corner.
      if (d2 > (cockpit ? 112*112 : 24*24) && sphere.center.distanceToSquared(player) > (24 + sphere.radius) ** 2 &&
        (d2 > (limit + sphere.radius) ** 2 || (view && !view.intersectsSphere(sphere)))) continue;
      if (slots[shown] !== i) {
        slots[shown] = i;
        for (let j = 0; j < 16; j++) mesh.instanceMatrix.array[shown*16 + j] = matrixData[i*16 + j]!;
        if (colours) for (let j = 0; j < 3; j++) mesh.instanceColor!.array[shown*3 + j] = colours[i*3 + j]!;
        dirty = true;
      }
      shown++;
    }
    if (dirty) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    mesh.count = shown;
    return (count - shown) * triangles;
  };
}

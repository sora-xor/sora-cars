import * as THREE from 'three';
import { poseAt, type PeriodCityCourse } from './layout';

const inverse = new THREE.Matrix4(), eye = new THREE.Vector3();
const halfWidth = 9, halfHeight = 2.8;

/** The convex hull of a row of eye boxes covers the approach to a block.
 * Test the smaller union of consecutive swept boxes at draw time. A point
 * on one sweep is a convex combination of the two end boxes' corners. */
function onApproach(path: THREE.Vector3[], p: THREE.Vector3) {
  for (let i = 1; i < path.length; ++i) {
    const a = path[i-1]!, b = path[i]!;
    const x = b.x-a.x, z = b.z-a.z;
    const u = THREE.MathUtils.clamp(((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z || 1),0,1);
    if (Math.abs(p.x-a.x-u*x) <= halfWidth && Math.abs(p.z-a.z-u*z) <= halfWidth &&
        Math.abs(p.y-a.y-u*(b.y-a.y)) <= halfHeight) return true;
  }
  return false;
}

/** Extra index range for static single-sided railings, posts and fittings.
 * Keep all original indices for shadows and other views. On the approach
 * only submit triangles that might face any eye in the street. Use the
 * actual winding of the packed float32 vertices, never the shading normal
 * (the convex mirrors have their own normals). No vertex copies or new draws. */
export function* prepareStreetMetal(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>,
  course: PeriodCityCourse, progress: number, origin: THREE.Vector3): Generator<void> {
  const g = mesh.geometry, index = g.index, position = g.attributes.position;
  if (!index || index.count < 6000 || !(position instanceof THREE.BufferAttribute) ||
      position.itemSize !== 3 || !(position.array instanceof Float32Array) || g.groups.length ||
      g.drawRange.start || g.drawRange.count !== Infinity || mesh.material.side !== THREE.FrontSide) return;
  const path: THREE.Vector3[] = [];
  for (let d = 14; d <= 574; d += 56) {
    const p = poseAt(course, progress - d);
    path.push(new THREE.Vector3(p.x, p.y + 2.3, p.z).sub(origin));
  }
  const src = index.array, v = position.array;
  const packed = src instanceof Uint32Array ? new Uint32Array(src.length*2) : new Uint16Array(src.length*2);
  packed.set(src);
  let end = src.length;
  for (let i = 0; i < src.length; i += 3) {
    if (i && i % (3*4096) === 0) yield;
    const a = 3*src[i]!, b = 3*src[i+1]!, c = 3*src[i+2]!;
    const x = v[a]!, y = v[a+1]!, z = v[a+2]!;
    const ux = v[b]! - x, uy = v[b+1]! - y, uz = v[b+2]! - z;
    const vx = v[c]! - x, vy = v[c+1]! - y, vz = v[c+2]! - z;
    const nx = uy*vz - uz*vy, ny = uz*vx - ux*vz, nz = ux*vy - uy*vx;
    // Max dot(normal, eye - vertex) across each box. Add another metre
    // of clearance on every axis to retain grazing edges under rounding.
    const threshold = nx*x+ny*y+nz*z - (halfWidth+1)*(Math.abs(nx)+Math.abs(nz)) - (halfHeight+1)*Math.abs(ny);
    for (const p of path) {
      if (nx*p.x+ny*p.y+nz*p.z < threshold) continue;
      packed[end++] = src[i]!;
      packed[end++] = src[i+1]!;
      packed[end++] = src[i+2]!;
      break;
    }
  }
  const full = src.length;
  // Skip the extra index storage when a hairpin exposes most faces.
  if (end - full > .88 * full) return;
  g.setIndex(new THREE.BufferAttribute(packed.subarray(0, end), 1));
  g.setDrawRange(0, full);
  mesh.onBeforeRender = (_renderer, _scene, camera, _geometry, material) => {
    if (!(camera as THREE.PerspectiveCamera).isPerspectiveCamera || (camera as THREE.ArrayCamera).isArrayCamera ||
        material.side !== THREE.FrontSide || (material as THREE.MeshStandardMaterial).wireframe) return;
    // A mirrored projection or a reflected camera can reverse winding.
    const projection = camera.projectionMatrix.elements;
    if (projection[0]*projection[5] <= 0 || camera.matrixWorld.determinant() <= 0) return;
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
    if (onApproach(path, eye)) g.setDrawRange(full, end - full);
  };
  mesh.onAfterRender = () => g.setDrawRange(0, full);
}

import * as THREE from 'three';
import { realThinWire } from './thin-wires';

interface Run {
  start: number;
  end: number;
  box: THREE.Box3;
  left?: Run;
  right?: Run;
}

const view = new THREE.Frustum(), modelView = new THREE.Matrix4(), clip = new THREE.Matrix4();

/** Bound contiguous runs in the existing triangle order. A hairpin can put
 * both ends in view, so retain everything between the first and last hits. */
function endpoint(run: Run, first: boolean): number {
  if (!view.intersectsBox(run.box)) return -1;
  if (!run.left || !run.right) return first ? run.start : run.end;
  const hit = endpoint(first ? run.left : run.right, first);
  return hit >= 0 ? hit : endpoint(first ? run.right : run.left, first);
}

/** thin-wires.ts grows the pentagonal cables along unit object normals.
 * Use the deepest vertex possible in the entire row, before displacement,
 * and the full grown radius. The depth pass uses the original tube. */
function wireAllowance(box: THREE.Box3, projection: THREE.Matrix4): number {
  const { min, max } = box, m = modelView.elements, p = projection.elements;
  const depth = p[15] > .5 ? 1 : Math.max(.001, -m[14]
    - m[2] * (m[2] < 0 ? max.x : min.x)
    - m[6] * (m[6] < 0 ? max.y : min.y)
    - m[10] * (m[10] < 0 ? max.z : min.z));
  // CubeCamera flips the vertical projection. The shader clamps the
  // resulting negative pixel radius to zero.
  return Math.max(0, realThinWire.minPixels.value * depth / (p[5] * realThinWire.height.value * Math.cos(Math.PI / 5)));
}

/** The road, kerbs and utility fittings span the entire course in a few
 * immutable buffers. Restrict each draw to its lens, including cube faces,
 * the rear view and the sun, without changing sort bounds or uploading data. */
export function limitRoadDraw(mesh: THREE.Mesh, utility = false): void {
  const geometry = mesh.geometry, { index } = geometry, attribute = geometry.attributes.position;
  if (!(attribute instanceof THREE.BufferAttribute) || attribute.itemSize !== 3 || attribute.normalized ||
      !(attribute.array instanceof Float32Array)) return;
  const position: THREE.BufferAttribute = attribute, count = index?.count ?? position.count;
  const standard = THREE.Object3D.prototype;
  if (count < 768 || count % 3 || geometry.groups.length ||
      mesh.onBeforeRender !== standard.onBeforeRender || mesh.onAfterRender !== standard.onAfterRender ||
      mesh.onBeforeShadow !== standard.onBeforeShadow || mesh.onAfterShadow !== standard.onAfterShadow) return;
  const posVersion = position.version, indexVersion = index?.version;
  const point = new THREE.Vector3();
  function build(start: number, end: number): Run {
    if (end - start > 384) {
      const middle = start + 3 * Math.floor((end - start) / 6);
      const left = build(start, middle), right = build(middle, end);
      return { start, end, box: left.box.clone().union(right.box), left, right };
    }
    const box = new THREE.Box3();
    for (let i = start; i < end; i++)
      box.expandByPoint(point.fromArray(position.array, (index ? index.array[i]! : i) * 3));
    return { start, end, box };
  }
  const root = build(0, count);
  let active = false, start = 0, length = 0;
  function restore(): void {
    if (active) geometry.setDrawRange(start, length);
    active = false;
  }
  function select(camera: THREE.Camera, wires: boolean): void {
    restore(); // A prior draw may have been interrupted before onAfterRender.
    if ((camera as THREE.ArrayCamera).isArrayCamera || mesh.geometry !== geometry ||
        geometry.attributes.position !== position || geometry.index !== index ||
        position.version !== posVersion || index?.version !== indexVersion || geometry.drawRange.start % 3) return;
    modelView.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
    clip.multiplyMatrices(camera.projectionMatrix, modelView);
    view.setFromProjectionMatrix(clip, camera.coordinateSystem, camera.reversedDepth);
    // Allow for float32 model-view transforms kilometres from the origin.
    const grow = wires ? wireAllowance(root.box, camera.projectionMatrix) : 0;
    if (!Number.isFinite(grow)) return;
    for (const plane of view.planes) plane.constant += .06 + grow;
    // Projected z and w nearly coincide at the race camera's 600 m
    // far plane. Keep a metre there for cancellation after float rounding.
    view.planes[4]!.constant += 1;
    start = geometry.drawRange.start;
    length = geometry.drawRange.count;
    const first = endpoint(root, true);
    const from = Math.max(start, first);
    const to = first < 0 ? from : Math.min(start + length, endpoint(root, false));
    geometry.setDrawRange(from, Math.max(0, to - from));
    active = true;
  }
  mesh.onBeforeRender = (_renderer, _scene, camera) => select(camera, utility);
  mesh.onBeforeShadow = (_renderer, _scene, _camera, shadow) => select(shadow, false);
  mesh.onAfterRender = mesh.onAfterShadow = restore;
}

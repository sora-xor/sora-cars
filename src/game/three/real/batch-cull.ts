import * as THREE from 'three';

/**
 * Round 27, sixth pass: the culling of a batch whose instances never move (the period city's flora in the real picture),
 * at a fraction of three's cost.
 *
 * three's BatchedMesh culls instance by instance on every render: it reads each instance's matrix back, moves its
 * geometry's bounding sphere by it, tests the frustum, sorts the survivors front to back and uploads its indirect texture
 * again. At Nara that was 1.7 ms of every frame on the main thread (ten chunks of flora, eleven thousand plants). Here the
 * spheres are moved once (the instances never move), the frustum is the same test on them (so the same instances are
 * drawn), nothing at all is done while the camera holds still, and the draw lists and the indirect texture change only
 * when the set drawn does. The instances are drawn in their own order, not sorted: the flora's leaves are alpha-tested
 * (opaque), so the order changes no pixel but where two leaves lie at exactly the same depth.
 *
 * It writes what three's own culling writes (three 0.186's BatchedMesh fields below). A batch whose instances change
 * after it is set (added, removed, shown or hidden) is measured again; one whose matrices change is not for this.
 */
interface BatchFields {
  _instanceInfo: { visible: boolean; active: boolean; geometryIndex: number }[];
  _geometryInfo: { start: number; count: number }[];
  _multiDrawStarts: Int32Array;
  _multiDrawCounts: Int32Array;
  _multiDrawCount: number;
  _multiDrawBytesPerElement: number;
  _indirectTexture: THREE.DataTexture;
  _visibilityChanged: boolean;
}

const local = new THREE.Matrix4(), instance = new THREE.Matrix4(), sphere = new THREE.Sphere(), frustum = new THREE.Frustum();

/** Marks a batch as static and gives it the cheap culling (sortObjects off). Returns the batch. */
export function cullStaticBatch(batch: THREE.BatchedMesh): THREE.BatchedMesh {
  const fields = batch as unknown as BatchFields;
  const own = THREE.BatchedMesh.prototype.onBeforeRender;
  // Per instance: centre x, y, z and radius in the batch's frame (radius -1: not drawn).
  let spheres = new Float64Array(0);
  // The frustum matrix the draw lists were made for (NaN: none yet).
  const last = new Float64Array(16).fill(NaN);
  batch.sortObjects = false;
  batch.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
    // An array camera or wireframe: three's own culling.
    if ((camera as THREE.ArrayCamera).isArrayCamera || (material as THREE.MeshBasicMaterial).wireframe) {
      last.fill(NaN);
      own.call(this, renderer, scene, camera, geometry, material, group);
      return;
    }
    const info = fields._instanceInfo;
    const remeasure = fields._visibilityChanged || spheres.length !== info.length * 4;
    if (remeasure) {
      spheres = new Float64Array(info.length * 4);
      for (let i = 0; i < info.length; i++) {
        const item = info[i]!;
        if (!item.visible || !item.active) { spheres[i * 4 + 3] = -1; continue; }
        batch.getMatrixAt(i, instance);
        batch.getBoundingSphereAt(item.geometryIndex, sphere)!.applyMatrix4(instance);
        spheres[i * 4] = sphere.center.x; spheres[i * 4 + 1] = sphere.center.y; spheres[i * 4 + 2] = sphere.center.z;
        spheres[i * 4 + 3] = sphere.radius;
      }
    }
    // The frustum in the batch's frame, as three makes it.
    local.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(batch.matrixWorld);
    const e = local.elements;
    let same = !remeasure;
    for (let k = 0; k < 16 && same; k++) same = e[k] === last[k];
    if (same) return;
    for (let k = 0; k < 16; k++) last[k] = e[k]!;
    frustum.setFromProjectionMatrix(local, camera.coordinateSystem, camera.reversedDepth);
    const planes = frustum.planes, index = geometry.getIndex(), bytes = index === null ? 1 : index.array.BYTES_PER_ELEMENT;
    const starts = fields._multiDrawStarts, counts = fields._multiDrawCounts, geometries = fields._geometryInfo;
    const indirect = fields._indirectTexture.image.data as unknown as Uint32Array;
    let n = 0, changed = remeasure;
    for (let i = 0, l = info.length; i < l; i++) {
      const o = i * 4, r = spheres[o + 3]!;
      if (r < 0) continue;
      const x = spheres[o]!, y = spheres[o + 1]!, z = spheres[o + 2]!;
      let inside = true;
      // three's Frustum.intersectsSphere, inline.
      for (let p = 0; p < 6; p++) {
        const plane = planes[p]!, normal = plane.normal;
        if (normal.x * x + normal.y * y + normal.z * z + plane.constant < -r) { inside = false; break; }
      }
      if (!inside) continue;
      const g = geometries[info[i]!.geometryIndex]!, start = g.start * bytes;
      if (!changed && (starts[n] !== start || counts[n] !== g.count || indirect[n] !== i)) changed = true;
      starts[n] = start; counts[n] = g.count; indirect[n] = i;
      n++;
    }
    if (n !== fields._multiDrawCount) changed = true;
    if (changed) fields._indirectTexture.needsUpdate = true;
    fields._multiDrawCount = n;
    fields._multiDrawBytesPerElement = bytes;
    fields._visibilityChanged = false;
  };
  return batch;
}

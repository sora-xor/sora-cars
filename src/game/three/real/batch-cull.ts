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

// Small roadside plants use contiguous geometry in planting order. Several
// hundred different tufts can then share a handful of draws. A vertex keeps
// its original matrix and tint slot even when adjacent ranges are joined.
// Larger plantings use the usual shared templates and zero in this attribute.
const plantMaterials = new WeakSet<THREE.Material>();
const pars = THREE.ShaderChunk.batching_pars_vertex;
const plantPars = pars.replace('int size = textureSize( batchingIdTexture',
  'if (soraPlantSlot > 0.) return soraPlantSlot - 1.;\n\t\tint size = textureSize( batchingIdTexture');

export function preparePlantSlots(material: THREE.Material) {
  if (plantPars === pars || plantMaterials.has(material)) return;
  const compile = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = function(shader, renderer) {
    compile.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <batching_pars_vertex>',
      'attribute float soraPlantSlot;\n' + plantPars);
  };
  material.customProgramCacheKey = function() { return key.call(this) + '/plant-slots'; };
  plantMaterials.add(material);
}

/** Marks a batch as static and gives it the cheap culling (sortObjects off). Returns the batch. */
export function cullStaticBatch(batch: THREE.BatchedMesh, planted = false): THREE.BatchedMesh {
  const fields = batch as unknown as BatchFields;
  const own = THREE.BatchedMesh.prototype.onBeforeRender;
  // Per instance: centre x, y, z and radius in the batch's frame (radius -1: not drawn).
  let spheres = new Float64Array(0);
  let dirty = false;
  // The frustum matrix the draw lists were made for (NaN: none yet).
  const last = new Float64Array(16).fill(NaN);
  let lastJoined = false;
  batch.sortObjects = false;
  batch.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
    // An array camera or wireframe: three's own culling.
    if ((camera as THREE.ArrayCamera).isArrayCamera || (material as THREE.MeshBasicMaterial).wireframe) {
      last.fill(NaN);
      // Three consumes the visibility flag even though it doesn't refresh our spheres.
      dirty ||= fields._visibilityChanged;
      own.call(this, renderer, scene, camera, geometry, material, group);
      return;
    }
    const info = fields._instanceInfo;
    const resize = spheres.length !== info.length * 4;
    const remeasure = fields._visibilityChanged || dirty || resize;
    if (remeasure) {
      // Detail swaps hide and reveal existing slots. Keep their backing store.
      if (resize) spheres = new Float64Array(info.length * 4);
      for (let i = 0; i < info.length; i++) {
        const item = info[i]!;
        if (!item.visible || !item.active) { spheres[i * 4 + 3] = -1; continue; }
        batch.getMatrixAt(i, instance);
        batch.getBoundingSphereAt(item.geometryIndex, sphere)!.applyMatrix4(instance);
        spheres[i * 4] = sphere.center.x; spheres[i * 4 + 1] = sphere.center.y; spheres[i * 4 + 2] = sphere.center.z;
        spheres[i * 4 + 3] = sphere.radius;
      }
      dirty = false;
    }
    // The frustum in the batch's frame, as three makes it.
    local.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(batch.matrixWorld);
    const e = local.elements;
    const join = planted && plantMaterials.has(material);
    const modeChanged = lastJoined !== join;
    let same = !remeasure && !modeChanged;
    for (let k = 0; k < 16 && same; k++) same = e[k] === last[k];
    if (same) return;
    lastJoined = join;
    for (let k = 0; k < 16; k++) last[k] = e[k]!;
    frustum.setFromProjectionMatrix(local, camera.coordinateSystem, camera.reversedDepth);
    const planes = frustum.planes, index = geometry.getIndex(), bytes = index === null ? 1 : index.array.BYTES_PER_ELEMENT;
    const starts = fields._multiDrawStarts, counts = fields._multiDrawCounts, geometries = fields._geometryInfo;
    const indirect = fields._indirectTexture.image.data as unknown as Uint32Array;
    let n = 0, changed = remeasure || modeChanged;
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
      // A culled slot breaks the run. Never fill the holes, reorder
      // alpha-tested leaves or merge for an unrelated override material.
      if (join && n && starts[n - 1]! + counts[n - 1]! * bytes === start) {
        counts[n - 1] += g.count;
        continue;
      }
      if (!changed && (starts[n] !== start || counts[n] !== g.count || indirect[n] !== i)) changed = true;
      starts[n] = start; counts[n] = g.count; indirect[n] = i;
      n++;
    }
    if (n !== fields._multiDrawCount) changed = true;
    // Even when every vertex carries a slot, the fallback usampler2D is
    // active. WebGL validates its integer format before running the shader.
    // Allocate it on first use, then only refresh it for indirect draws.
    if (!fields._indirectTexture.version || (changed && !join)) fields._indirectTexture.needsUpdate = true;
    fields._multiDrawCount = n;
    fields._multiDrawBytesPerElement = bytes;
    fields._visibilityChanged = false;
  };
  return batch;
}

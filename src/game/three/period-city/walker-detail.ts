import * as THREE from 'three';

/**
 * The close outfits, hair and expressions still move individual vertices.
 * Store just the extra triangles over the existing vertex streams. See
 * scripts/build-walker-detail.ts for the tolerances and cache layout.
 */
export const WALKER_INDEX_VERSION = 0x574c4401;
export const WALKER_INDEX_FILE = 'assets/models/komichi/walkers-v2.bin';

export const walkerParts = ['body','coat','face','hair','strands'] as const;
type Part = typeof walkerParts[number];
const extra = { body: .44, coat: .20, face: .16, hair: .41, strands: .36 };
const batches = new WeakMap<THREE.BatchedMesh, { part: Part; start: number }>();

export function walkerBatch(part: Part, capacity: number, vertices: number, indices: number, material: THREE.Material) {
  const mesh = new THREE.BatchedMesh(capacity, vertices, indices + Math.ceil(indices*extra[part]/3)*3, material);
  batches.set(mesh, { part, start: indices });
  return mesh;
}

export function walkerSource(mesh: THREE.BatchedMesh) {
  return batches.get(mesh);
}

// Old GLBs, a partially available wardrobe or locally edited seams must
// never take index ranges stitched for another cut of the same size.
export function topologyId(index: THREE.BufferAttribute, start: number, count: number) {
  const a = index.array;
  let signature = count;
  for (let i = start; i < start + count; i++) signature = Math.imul(signature ^ a[i]!, 16777619);
  return signature >>> 0;
}

type Level = { start: number; count: number; error: number };

function selectPerLens(mesh: THREE.BatchedMesh, levels: Map<number, Level[]>) {
  const original = mesh.onBeforeRender, buffer = new THREE.Vector2();
  let height = 810, shadow = false;
  mesh.onBeforeRender = function(renderer,scene,camera,geometry,material,group) {
    shadow = (material as THREE.MeshDepthMaterial).isMeshDepthMaterial ||
      (material as THREE.MeshDistanceMaterial).isMeshDistanceMaterial;
    if (!shadow) height = renderer.getRenderTarget?.()?.height ?? renderer.getDrawingBufferSize?.(buffer).y ?? 810;
    original.call(this,renderer,scene,camera,geometry,material,group);
  };
  mesh.sortObjects = true;
  // Three has already culled off-screen instances here. Use the actual
  // focal length for each pass, including a cropped or zoomed camera.
  // Keep the estimated silhouette error below half a pixel, allowing
  // for stature and the near side of a moving shoulder or parasol.
  mesh.setCustomSort((list,camera) => {
    if (!shadow && !(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
    const focal = 1.1 * height * Math.abs(camera.projectionMatrix.elements[5]);
    for (let i=0; i<list.length; i++) {
      const item = list[i]!, cuts = levels.get(item.start);
      if (!cuts) continue;
      for (let j=cuts.length-1; j>=0; j--) {
        const cut = cuts[j]!;
        if (!shadow && item.z - 1.1 < cut.error*focal) continue;
        item.start = cut.start;
        item.count = cut.count;
        break;
      }
    }
  });
}

export async function installWalkerDetail(root: THREE.BatchedMesh, bytes: ArrayBuffer, signal?: AbortSignal) {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  await MeshoptDecoder.ready;
  if (signal?.aborted || !MeshoptDecoder.supported) return;
  const data = new DataView(bytes);
  let cursor = 0;
  const read = () => { const value = data.getUint32(cursor,true); cursor += 4; return value; };
  if (read() !== WALKER_INDEX_VERSION) return;
  const parts = read();
  let slice = performance.now();
  for (let part=0; part<parts; part++) {
    const kind = walkerParts[read()], vertices = read(), count = read(), records = read();
    const mesh = [root,...root.children].find(o => batches.get(o as THREE.BatchedMesh)?.part === kind) as THREE.BatchedMesh | undefined;
    const valid = mesh && mesh.geometry.getAttribute('position').count === vertices && batches.get(mesh)!.start === count;
    const levels = new Map<number,Level[]>();
    const packed = mesh?.geometry.index;
    let end = count;
    for (let i=0; i<records; i++) {
      const start = read(), size = read(), signature = read(), first = read(), span = read();
      const error = read() * .000001, length = read(), compressed = read();
      const block = new Uint8Array(bytes,cursor,compressed);
      cursor += compressed;
      if (!valid || !packed || start+size > count || first+span > vertices || end+length > packed.count ||
          !length || length%3 || length > size || topologyId(packed,start,size) !== signature) continue;
      // Decode and upload alongside streaming without monopolising a frame.
      if (performance.now()-slice > 3) {
        await new Promise(resolve => setTimeout(resolve,0));
        if (signal?.aborted) return;
        slice = performance.now();
      }
      const local = new Uint16Array(length);
      MeshoptDecoder.decodeIndexBuffer(new Uint8Array(local.buffer),length,2,block);
      for (let k=0; k<length; k++) {
        if (local[k]! >= span) throw Error('Walker detail outside fitted garment');
        packed.array[end+k] = first + local[k]!;
      }
      let cuts = levels.get(start);
      if (!cuts) levels.set(start, cuts = []);
      cuts.push({ start:end, count:length, error });
      end += length;
    }
    if (valid && packed && end>count) {
      packed.addUpdateRange(count,end-count);
      packed.needsUpdate = true;
      selectPerLens(mesh,levels);
    }
  }
}

/** Fetch beside the original GLBs. A failed or missing companion leaves
 * the unmodified fits available, including through a streaming teardown. */
export async function prepareWalkerDetail(mesh: THREE.BatchedMesh, ready: Promise<unknown>) {
  if (typeof window === 'undefined') { await ready; return; }
  const controller = new AbortController();
  const cancel = () => controller.abort();
  mesh.geometry.addEventListener('dispose',cancel);
  try {
    const data = fetch(import.meta.env.BASE_URL + WALKER_INDEX_FILE,{signal:controller.signal})
      .then(r=>r.ok ? r.arrayBuffer() : null).catch(()=>null);
    const [, bytes] = await Promise.all([ready,data]);
    if (bytes && !controller.signal.aborted) {
      try { await installWalkerDetail(mesh,bytes,controller.signal); }
      catch (error) { console.warn('Keeping full pedestrian detail',error); }
    }
  } finally {
    mesh.geometry.removeEventListener('dispose',cancel);
  }
}

import type { WebGLRenderer, InstancedMesh, BatchedMesh, MeshStandardMaterial } from 'three';
import type { RenderItem } from 'three/src/renderers/webgl/WebGLRenderLists.js';

// Three groups opaque instances and skinned meshes but two other common
// switches within a material are per-instance tint and RGB vs RGBA vertices.
// Alternating the near and far shop models used to rebuild the program
// parameters and refresh the lights for almost every instance group.
function variant(item: RenderItem): number {
  const object = item.object as InstancedMesh & BatchedMesh;
  const attrs = item.geometry?.attributes;
  return item.materialVariant * 16 + (object.isBatchedMesh ? 8 : 0) + (object.instanceColor ? 4 : 0) +
    (item.material.vertexColors && attrs?.color?.itemSize === 4 ? 2 : 0) +
    (attrs?.tangent && (item.material as MeshStandardMaterial).normalMap ? 1 : 0);
}

// Program ids are only a sorting hint. Program and uniform selection still
// belong to the renderer. Preserve explicit layer order, including decals,
// and leave all transparent or transmissive draws to Three's depth sort.
export function opaqueOrder(renderer: WebGLRenderer) {
  // Three reuses its render items. The list is sorted synchronously and
  // render.frame advances before the next list, including secondary views.
  // Cache on that list entry so one program lookup covers all comparisons.
  type Entry = RenderItem & { soraSortFrame?: number; soraSortProgram?: number; soraSortVariant?: number };
  const render = renderer.info?.render;
  function prepare(item: Entry) {
    if (render && item.soraSortFrame === render.frame) return;
    item.soraSortFrame = render?.frame;
    item.soraSortProgram = (renderer.properties.get(item.material) as {currentProgram?: {id:number}}).currentProgram?.id ?? -1;
    item.soraSortVariant = variant(item);
  }
  // The WebGL render list uses the numeric material id (internal to Three).
  const id = (item: RenderItem) => (item.material as typeof item.material & {id: number}).id;
  return (a: Entry, b: Entry) => {
    const layer = a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder;
    if (layer) return layer;
    prepare(a); prepare(b);
    if (a.material !== b.material) return a.soraSortProgram! - b.soraSortProgram! || id(a) - id(b);
    return a.soraSortVariant! - b.soraSortVariant! || a.z - b.z || a.id - b.id;
  };
}

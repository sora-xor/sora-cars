import * as THREE from 'three';
import type { CityMaterialKey } from './geometry';

// Opaque, world-anchored materials only. Curve mirrors carry chunk-local
// centres in their metal vertices. The flags' motion is entirely in the
// shader and follows their cityCloth attribute and the shared race clock.
const fixed = new Set<CityMaterialKey>(['ground','lamp','wall','stone','granite','roof','glass',
  'sign','painted','shop','neon','floodlit','awning','flag']);
type Surface = THREE.Mesh<THREE.BufferGeometry,THREE.Material>;
type Block = { root: THREE.Group; position: THREE.Vector3; surfaces: Map<CityMaterialKey,Surface> };
interface Piece { source: Surface; block: Block; start: number; end: number }
interface Row { mesh: Surface; parts: Piece[] }
interface Sector { blocks: Map<number,Block>; rows: Row[]; todo: CityMaterialKey[] }

const width = 5;
const view = new THREE.Frustum(), clip = new THREE.Matrix4();
const boxTest = new THREE.Box3(), shift = new THREE.Vector3();

/** A row of lamps, signs or joinery can be 80 m long but only a few
 * metres tall. Its sphere frequently overlaps a side or sky camera when
 * none of its vertices can contribute. The same test serves Three's
 * individual shadow draws and the pieces of a packed colour draw. */
export class BlockSurface extends THREE.Mesh<THREE.BufferGeometry,THREE.Material> {
  intersectsFrustum(camera: THREE.Frustum): boolean {
    if (!camera.intersectsObject(this)) return false;
    const box = this.geometry.boundingBox;
    if (!box) return true;
    const m = this.matrixWorld, a = m.elements;
    boxTest.copy(box);
    if (a[0] === 1 && a[5] === 1 && a[10] === 1 && !a[1] && !a[2] && !a[4] && !a[6] && !a[8] && !a[9])
      boxTest.translate(shift.setFromMatrixPosition(m));
    else boxTest.applyMatrix4(m);
    // Keep a margin for float positions re-based into a neighbouring block.
    return camera.intersectsBox(boxTest.expandByScalar(.01));
  }
}

export function blockSurface(key: CityMaterialKey, geometry: THREE.BufferGeometry, material: THREE.Material): Surface {
  // Leave animated/displaced surfaces on their own bounds.
  return key !== 'flag' && (fixed.has(key) || key === 'metal')
    ? new BlockSurface(geometry,material) : new THREE.Mesh(geometry,material);
}
function pack(blocks: Block[], key: CityMaterialKey): Row | undefined {
  const parts: Piece[] = [];
  const origin = blocks.find(b=>b.surfaces.has(key))?.position;
  if (!origin) return;
  let end = 0, vertices = 0;
  const template = new Map<string,THREE.BufferAttribute>();
  for (const block of blocks) {
    const source = block.surfaces.get(key);
    if (!source) continue;
    const geometry = source.geometry, attributes = geometry.attributes;
    if (parts.length && parts[0]!.source.material !== source.material) return;
    // Lamps that lack a printed paper shade read a zero stamp.
    const optional = key === 'lamp' ? 'cityPaper' : undefined;
    const position = attributes.position;
    if (!position || position.itemSize !== 3 || !(position.array instanceof Float32Array)) return;
    for (const [name,attr] of Object.entries(attributes)) {
      if (!(attr instanceof THREE.BufferAttribute) || attr.count !== position.count) return;
      const first = template.get(name);
      if (first) {
        if (first.itemSize !== attr.itemSize || first.normalized !== attr.normalized ||
            first.gpuType !== attr.gpuType || first.array.constructor !== attr.array.constructor) return;
      } else if (parts.length && name !== optional) return;
      else template.set(name,attr);
    }
    for (const name of template.keys()) if (!attributes[name] && name !== optional) return;
    const start = end;
    end += geometry.index!.count;
    vertices += position.count;
    parts.push({source,block,start,end});
  }
  if (parts.length<2) return;
  // A five-block row can exceed 100k vertices. Pack straight into the
  // upload buffers instead of cloning positions and growing a JS index
  // array during a live streaming slice. Keep 65535 for primitive restart.
  const geometry = new THREE.BufferGeometry();
  const indices = vertices > 65535 ? new Uint32Array(end) : new Uint16Array(end);
  geometry.setIndex(new THREE.BufferAttribute(indices,1));
  for (const [name,attr] of template) {
    const ArrayType = attr.array.constructor as THREE.TypedArrayConstructor;
    const dst = new THREE.BufferAttribute(new ArrayType(vertices*attr.itemSize),attr.itemSize,attr.normalized);
    dst.gpuType = attr.gpuType;
    geometry.setAttribute(name,dst);
  }
  const positions = geometry.attributes.position!.array;
  const bounds = new THREE.Box3(), box = new THREE.Box3(), offset = new THREE.Vector3();
  let vertex = 0;
  for (const {source,block,start} of parts) {
    const src = source.geometry;
    const index = src.index!.array;
    for (let i=0; i<index.length; i++) indices[start+i] = index[i]! + vertex;
    offset.subVectors(block.position,origin);
    const from = src.attributes.position!.array;
    for (let i=0, j=vertex*3; i<from.length; i+=3, j+=3) {
      positions[j] = from[i]! + offset.x;
      positions[j+1] = from[i+1]! + offset.y;
      positions[j+2] = from[i+2]! + offset.z;
    }
    for (const [name,attr] of Object.entries(src.attributes)) {
      if (name !== 'position') geometry.attributes[name]!.array.set(attr.array,vertex*attr.itemSize);
    }
    if (src.boundingBox) box.copy(src.boundingBox);
    else src.boundingSphere!.getBoundingBox(box);
    bounds.union(box.translate(offset));
    vertex += src.attributes.position!.count;
  }
  // Even with per-piece culling, Three needs the centre for its opaque
  // sort. Reuse the city builder's bounds to avoid two first-draw scans.
  geometry.boundingBox = bounds;
  geometry.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
  const mesh = new THREE.Mesh(geometry,parts[0]!.source.material);
  mesh.name = 'Street blocks / '+key;
  mesh.receiveShadow = parts[0]!.source.receiveShadow;
  mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
  mesh.frustumCulled = false; // The individual pieces have already passed the camera test.
  return {mesh,parts};
}

/** Colour draws share immutable vertex buffers across consecutive 80 m
 * blocks. The original chunks remain the authority for streaming, shadows,
 * and any non-contiguous set of visible pieces. Each colour pass (including
 * the six reflection faces) tests its own camera independently. */
export class BlockSurfaces {
  private readonly sectors = new Map<number,Sector>();
  private readonly hidden: Surface[] = [];
  private readonly appended: Surface[] = [];

  add(index: number, root: THREE.Group, solids: ReadonlyMap<CityMaterialKey,Surface>) {
    const id = Math.floor(index/width);
    let sector = this.sectors.get(id);
    if (!sector) this.sectors.set(id,sector = {blocks:new Map(),rows:[],todo:[]});
    const surfaces = new Map<CityMaterialKey,Surface>();
    for (const [key,mesh] of solids) {
      if (!fixed.has(key) || !mesh.geometry.index || mesh.material.transparent || !mesh.material.depthWrite ||
          mesh.geometry.groups.length || mesh.material.type === 'ShaderMaterial' || !mesh.geometry.boundingSphere) continue;
      surfaces.set(key,mesh);
    }
    sector.blocks.set(index, {root,position:root.position.clone(),surfaces});
    if (sector.blocks.size === width) sector.todo = [...fixed];
  }

  prepare(immediate: boolean, built?: THREE.BufferGeometry[]) {
    for (const sector of this.sectors.values()) {
      if (!sector.todo.length) continue;
      const blocks = [...sector.blocks].sort((a,b)=>a[0]-b[0]).map(([,block])=>block);
      while (sector.todo.length) {
        const row = pack(blocks,sector.todo.pop()!);
        if (row) {
          sector.rows.push(row);
          built?.push(row.mesh.geometry);
        }
        if (!immediate) return;
      }
    }
  }

  remove(index: number, release: (geometry: THREE.BufferGeometry) => void = geometry => geometry.dispose()) {
    const id = Math.floor(index/width);
    const sector = this.sectors.get(id);
    if (!sector || !sector.blocks.delete(index)) return;
    for (const row of sector.rows) release(row.mesh.geometry);
    sector.rows.length = sector.todo.length = 0;
    if (!sector.blocks.size) this.sectors.delete(id);
  }

  begin(scene: THREE.Scene,camera: THREE.Camera) {
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    view.setFromProjectionMatrix(clip,camera.coordinateSystem,camera.reversedDepth);
    for (const sector of this.sectors.values()) for (const {mesh,parts} of sector.rows) {
      let first = -1, last = -1;
      for (let i=0; i<parts.length; i++) {
        const {source,block} = parts[i]!;
        if (!block.root.visible || !source.visible || !source.layers.test(camera.layers)) continue;
        if (!(source instanceof BlockSurface ? source.intersectsFrustum(view) : view.intersectsObject(source))) continue;
        if (source.parent !== block.root || !block.root.position.equals(block.position) ||
            source.material !== mesh.material || (last>=0 && last !== i-1)) { first = -1; break; }
        if (first<0) first = i;
        last = i;
      }
      if (first<0 || last===first) continue;
      // Use the first block in key order, including when the initial window
      // was streamed backwards or its first visible piece is farther along.
      const base = parts[0]!.block;
      const parent = base.root.parent;
      if (!parent?.visible || parent.parent !== scene) continue;
      const e = mesh.matrixWorld.copy(parent.matrixWorld);
      const p = mesh.position.copy(base.position).applyMatrix4(parent.matrixWorld);
      e.setPosition(p);
      mesh.geometry.setDrawRange(parts[first]!.start,parts[last]!.end-parts[first]!.start);
      for (let i=first; i<=last; i++) {
        const {source} = parts[i]!;
        this.hidden.push(source);
        source.visible = false;
      }
      scene.children.push(mesh);
      this.appended.push(mesh);
    }
  }

  end(scene: THREE.Scene) {
    scene.children.length -= this.appended.length;
    for (const source of this.hidden) source.visible = true;
    this.hidden.length = this.appended.length = 0;
  }
}

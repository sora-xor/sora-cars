import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { compileFor, shadowCasterBatches } from '../shader-warmup';

// A reduced index is safe only while both of the original shadow callbacks
// are still in place. Damage replaces them and swaps in the grouped shell.
interface Shape {
  index: THREE.BufferAttribute | null;
  before: THREE.Mesh['onBeforeShadow'];
  after: THREE.Mesh['onAfterShadow'];
}
const known = new WeakMap<THREE.Mesh, Shape>();
export function registerShadowIndex(mesh: THREE.Mesh, index: THREE.BufferAttribute) {
  known.set(mesh, { index, before: mesh.onBeforeShadow, after: mesh.onAfterShadow });
}

interface Source extends Shape {
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

function shapeFor(mesh: THREE.Mesh, material: THREE.MeshStandardMaterial): Shape | undefined {
  const g = mesh.geometry;
  // A colour map has no effect on an opaque, uncut depth surface.
  if (mesh.customDepthMaterial || mesh.customDistanceMaterial || mesh.morphTargetInfluences ||
      material.alphaTest || material.alphaToCoverage || material.displacementMap || material.wireframe ||
      material.clippingPlanes || material.shadowSide != null || material.transparent || g.groups.length ||
      !(g.attributes.position?.array instanceof Float32Array) || g.attributes.position.itemSize !== 3 ||
      'isInterleavedBufferAttribute' in g.attributes.position) return;
  const registered = known.get(mesh);
  if (registered) return registered;
  if (mesh.onBeforeShadow !== THREE.Object3D.prototype.onBeforeShadow ||
      mesh.onAfterShadow !== THREE.Object3D.prototype.onAfterShadow || g.drawRange.start !== 0) return;
  const n = g.index?.count ?? g.attributes.position.count;
  if (g.drawRange.count < n) return;
  return { index: g.index, before: mesh.onBeforeShadow, after: mesh.onAfterShadow };
}

interface Part extends Shape { mesh: THREE.Mesh }

// Multi-draw still submits work for each slot. Body-colour, chrome and
// rubber pieces on the same detachable panel have the same depth finish
// and pivot. Likewise the pieces of one spinning wheel. Never bake a
// transform into the vertices, or join different suspension pivots.
function rigidGroups(parts: Part[]) {
  const groups = new Map<string,Source[]>();
  const identity = new THREE.Matrix4(), local = new THREE.Matrix4();
  for (const part of parts) {
    const { mesh } = part;
    const pivot = mesh.parent;
    // Fleet registration can precede the first scene matrix update. A
    // scaled radial already has its own local pose at construction time.
    const matrix = mesh.matrixAutoUpdate ? local.compose(mesh.position,mesh.quaternion,mesh.scale) : mesh.matrix;
    const join = mesh.visible && matrix.equals(identity) &&
      (typeof mesh.userData.part === 'number' || mesh.name.startsWith('Detailed coupe '));
    const key = pivot && join ? pivot.id + '/' + mesh.userData.part : String(mesh.id);
    let sources = groups.get(key);
    if (!sources) groups.set(key,sources=[]);
    sources.push({...part, geometry: mesh.geometry, material: mesh.material as THREE.Material});
  }
  return groups.values();
}

// A reduced caster often references only a fraction of the shell's vertices.
// Rims, grilles and bumper seams also repeat positions for their different
// normals, colours and UVs. Depth sees just xyz. Weld only bit-identical
// positions and keep the original winding and order of every triangle.
function depthGeometry(source: THREE.BufferGeometry, index: THREE.BufferAttribute | null) {
  const p = source.attributes.position!;
  const bits = new Uint32Array(p.array.buffer,p.array.byteOffset,p.array.length);
  const count = index?.count ?? p.count;
  const out = new Uint32Array(count);
  const vertices = new Uint32Array(Math.min(p.count,count)*3);
  const slots = new Uint32Array(2 ** Math.ceil(Math.log2(2 * Math.min(p.count,count) + 1)));
  const mask = slots.length - 1;
  let n = 0;
  for (let i = 0; i < count; i++) {
    const src = (index ? index.array[i]! : i)*3;
    const x = bits[src]!, y = bits[src+1]!, z = bits[src+2]!;
    const hash = Math.imul(x,73856093) ^ Math.imul(y,19349663) ^ Math.imul(z,83492791);
    let slot = (hash ^ (hash >>> 16)) & mask;
    while (slots[slot]) {
      const v = slots[slot]!-1;
      if (vertices[v] === x && vertices[v+1] === y && vertices[v+2] === z) break;
      slot = (slot + 1) & mask;
    }
    if (!slots[slot]) {
      slots[slot] = n+1;
      vertices[n++] = x; vertices[n++] = y; vertices[n++] = z;
    }
    out[i] = (slots[slot]!-1)/3;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(vertices.buffer,0,n),3));
  g.setIndex(new THREE.BufferAttribute(out,1));
  return g;
}

// The key light is usually low. Cover all bearings with overlapping
// cones, and keep the complete caster for other elevations and passes.
const bearings = Array.from({length:8}, (_,i) => {
  const angle = i*Math.PI/4;
  return new THREE.Vector3(Math.sin(angle), .36, Math.cos(angle)).normalize();
});
interface DepthRange { start: number; count: number }

// An ordinary FrontSide surface casts its BackSide into the directional
// map. A face with n·axis > .66 and a light with dir·axis > .88 has
// n·dir > .22 throughout this cone. Keep grazing, thin and degenerate
// triangles. Every other vertex, winding and source order is unchanged.
function casterRanges(g: THREE.BufferGeometry) {
  const index = g.index!, p = g.attributes.position!;
  if (index.count < 3*256) return;
  const omit = new Uint8Array(index.count / 3);
  const counts = new Uint32Array(bearings.length);
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone(), n = a.clone();
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(p,index.getX(i));
    b.fromBufferAttribute(p,index.getX(i+1)).sub(a);
    c.fromBufferAttribute(p,index.getX(i+2)).sub(a);
    n.crossVectors(b,c);
    const longest = Math.max(b.lengthSq(), c.lengthSq(), b.distanceToSquared(c));
    if (n.lengthSq() <= .007*.007*longest) continue;
    n.normalize();
    for (let j = 0; j < bearings.length; j++) {
      if (n.dot(bearings[j]!) <= .66) continue;
      omit[i/3]! |= 1 << j;
      counts[j]! += 3;
    }
  }
  let size = index.count;
  const ranges: (DepthRange | undefined)[] = [];
  for (const count of counts) {
    if (count < .1*index.count) { ranges.push(undefined); continue; }
    ranges.push({start:size, count:index.count-count});
    size += index.count-count;
  }
  if (!ranges.some(Boolean)) return;
  return {size,ranges,omit};
}

function selectCasterRanges(batch: THREE.BatchedMesh, cuts: Map<number,(DepthRange | undefined)[]>) {
  const inverse = new THREE.Matrix4(), sun = new THREE.Vector3(), local = sun.clone();
  const original = batch.onBeforeRender;
  let cast = false;
  batch.onBeforeRender = function(renderer, scene, camera, geometry, material, group) {
    const p = camera.projectionMatrix.elements;
    cast = camera instanceof THREE.OrthographicCamera &&
      material instanceof THREE.MeshDepthMaterial && material.side === THREE.BackSide &&
      !material.wireframe && !material.displacementMap && p[0] > 0 && p[5] > 0 && !p[1] && !p[4] && !p[8] && !p[9];
    original.call(this,renderer,scene,camera,geometry,material,group);
  };
  batch.sortObjects = true;
  // Three has already culled each part against this light. Only adjust
  // its index range, using the same float32 pose as the shadow shader.
  batch.setCustomSort((list,camera) => {
    if (!cast) return;
    sun.setFromMatrixColumn(camera.matrixWorld,2);
    for (const item of list) {
      const ranges = cuts.get(item.start);
      // r186 exposes the instance index on its multi-draw list entries.
      if (!ranges || !('index' in item) || typeof item.index !== 'number') continue;
      batch.getMatrixAt(item.index,inverse);
      // The fleet uses rigid pivots and lightly scaled tyres. A crushed
      // or reflected transform must keep the complete caster. Bound the
      // inverse norm so millimetre-scale faces retain the margin above.
      if (inverse.determinant() <= 0) continue;
      local.copy(sun).transformDirection(inverse.invert());
      const e = inverse.elements;
      if (e[0]**2 + e[1]**2 + e[2]**2 + e[4]**2 + e[5]**2 + e[6]**2 +
          e[8]**2 + e[9]**2 + e[10]**2 > 4) continue;
      for (let i=0; i<ranges.length; ++i) {
        const range = ranges[i];
        if (range && range.count < item.count && local.dot(bearings[i]!) > .88) {
          item.start = range.start;
          item.count = range.count;
        }
      }
    }
  });
}

// Shadow depth only needs positions. The independent steering, suspension, panel
// and wheel transforms come straight from the current pose. Keep special depth
// shaders and replacement parts on their own path.
class DepthGroup {
  readonly mesh: THREE.BatchedMesh;
  readonly sources: Source[][] = [];
  readonly material: THREE.MeshBasicMaterial;
  constructor(side: THREE.Side, parts: Part[]) {
    const shapes = new Map<THREE.BufferGeometry, Map<THREE.BufferAttribute | null, number>>();
    const packed: THREE.BufferGeometry[] = [];
    for (const { mesh: { geometry }, index } of parts) {
      let variants = shapes.get(geometry);
      if (!variants) shapes.set(geometry, variants = new Map());
      if (variants.has(index)) continue;
      const g = depthGeometry(geometry,index);
      variants.set(index, packed.length);
      packed.push(g);
    }
    const layouts = new Map<string,number>();
    const geometry: THREE.BufferGeometry[] = [];
    const instances: number[] = [];
    let vertices = 0, indices = 0;
    for (const sources of rigidGroups(parts)) {
      this.sources.push(sources);
      const ids = sources.map(s=>shapes.get(s.geometry)!.get(s.index)!);
      const key = ids.join(',');
      const id = layouts.get(key);
      if (id !== undefined) { instances.push(id); continue; }
      const g = ids.length === 1 ? packed[ids[0]!]! : mergeGeometries(ids.map(i=>packed[i]!))!;
      layouts.set(key,geometry.length);
      instances.push(geometry.length);
      geometry.push(g);
      vertices += g.attributes.position!.count;
      indices += g.index!.count;
    }
    const variants = geometry.map(g => side === THREE.FrontSide ? casterRanges(g) : undefined);
    for (let i=0; i<variants.length; ++i) {
      const variant = variants[i];
      if (variant) indices += variant.size - geometry[i]!.index!.count;
    }
    this.material = new THREE.MeshBasicMaterial({ side });
    const batch = this.mesh = new THREE.BatchedMesh(instances.length, vertices, indices, this.material);
    batch.name = 'Fleet shadow casters';
    batch.castShadow = true;
    batch.matrixAutoUpdate = batch.matrixWorldAutoUpdate = false;
    batch.sortObjects = batch.frustumCulled = false;
    const cuts = new Map<number,(DepthRange | undefined)[]>();
    const ids = geometry.map((g, i) => {
      const variant = variants[i];
      if (!variant) return batch.addGeometry(g);
      // The original range still determines bounds and fallback draws.
      const id = batch.addGeometry(g, -1, variant.size);
      const { indexStart } = batch.getGeometryRangeAt(id)!;
      const out = batch.geometry.index!.array;
      for (let j=0; j<variant.ranges.length; ++j) {
        const range = variant.ranges[j];
        if (!range) continue;
        range.start += indexStart;
        let cursor = range.start;
        for (let k=0; k<variant.omit.length; ++k) {
          if (variant.omit[k]! & (1 << j)) continue;
          const src = indexStart + k*3;
          out[cursor++] = out[src]!;
          out[cursor++] = out[src+1]!;
          out[cursor++] = out[src+2]!;
        }
      }
      cuts.set(indexStart,variant.ranges);
      return id;
    });
    for (const i of instances) batch.addInstance(ids[i]!);
    if (cuts.size) selectCasterRanges(batch,cuts);
  }

  pose(scene: THREE.Scene, camera: THREE.Camera, saved: THREE.Mesh[]) {
    const batch = this.mesh;
    batch.layers.mask = camera.layers.mask;
    for (let slot = 0; slot < this.sources.length; slot++) {
      const sources = this.sources[slot]!;
      const first = sources[0]!.mesh;
      let inScene: THREE.Object3D | null = first;
      while (inScene && inScene !== scene && inScene.visible) inScene = inScene.parent;
      let active = inScene === scene && first.matrixWorld.determinant() > 0;
      // A repaired or replaced part, modified visibility or independently
      // animated member leaves the whole group on the ordinary shadow path.
      for (let i = 0; active && i < sources.length; i++) {
        const { mesh, geometry, material, before, after } = sources[i]!;
        active = mesh.castShadow && mesh.visible && mesh.geometry === geometry &&
          mesh.onBeforeShadow === before && mesh.onAfterShadow === after &&
          !mesh.customDepthMaterial && !material.alphaTest && material === mesh.material && material.visible && mesh.layers.test(camera.layers) &&
          material.side === this.material.side && !geometry.groups.length &&
          (i === 0 || (mesh.parent === first.parent && mesh.matrixWorld.equals(first.matrixWorld)));
      }
      batch.setVisibleAt(slot, active);
      if (active) {
        batch.setMatrixAt(slot, first.matrixWorld);
        for (const { mesh } of sources) {
          saved.push(mesh);
          mesh.castShadow = false;
        }
      }
    }
  }

  dispose() { this.mesh.dispose(); this.material.dispose(); }
}

/** One hardware multi-draw per winding, only for the real pass's moving shadow map. */
export class FleetDepth {
  private readonly groups: DepthGroup[] = [];
  private readonly saved: THREE.Mesh[] = [];

  constructor(cars: readonly THREE.Object3D[]) {
    const bySide = new Map<THREE.Side, Part[]>();
    for (const car of cars) car.traverse(object => {
      if (!(object instanceof THREE.Mesh) || object.type !== 'Mesh' || !object.castShadow ||
        Array.isArray(object.material)) return;
      const shape = shapeFor(object, object.material);
      if (!shape) return;
      const side: THREE.Side = object.material.side;
      let list = bySide.get(side);
      if (!list) bySide.set(side, list = []);
      list.push({mesh: object, ...shape});
    });
    for (const [side, parts] of bySide) if (parts.length >= 4) this.groups.push(new DepthGroup(side, parts));
  }

  prepare(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const root = new THREE.Group();
    for (const group of this.groups) root.children.push(group.mesh);
    return Promise.all(shadowCasterBatches(root).map(batch =>
      compileFor(renderer, scene, camera, batch(), { fog: false, lights: false })));
  }

  draw(scene: THREE.Scene, camera: THREE.Camera, submit: () => void) {
    const n = scene.children.length;
    try {
      for (const group of this.groups) {
        group.pose(scene, camera, this.saved);
        scene.children.push(group.mesh);
      }
      submit();
    } finally {
      scene.children.length = n;
      for (const mesh of this.saved) mesh.castShadow = true;
      this.saved.length = 0;
    }
  }

  dispose() { for (const group of this.groups) group.dispose(); this.groups.length = 0; }
}

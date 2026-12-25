import * as THREE from 'three';
import { JoineryRuns, prepareJoineryRuns } from './joinery-runs';
import type { RoadModel } from './roads-plan';
import { keepLastCorner } from '../flat-corner';
import { focalPixels, prepareStreetDetail, streetLevel } from './street-detail';
import { joineryFaces, visibleFaces, type FacedLevel } from './joinery-faces';

interface Piece {
  readonly geometryId: number;
  readonly levels: readonly FacedLevel[];
  readonly sphere: THREE.Sphere;
}
interface Placement { matrix: THREE.Matrix4; paint?: string }
interface Block { name: RoadModel; placements: readonly Placement[] }
interface Entry { levels: readonly FacedLevel[]; sphere: THREE.Sphere; scale: number; local: THREE.Matrix4; radius: number }

// The same WebGL multi-draw fields used in real/batch-cull.ts (Three r186).
// Only the immutable geometry records and vertex/index buffers are shared.
// Each chunk owns its draw ranges, instance matrices, dyes and indirect map.
interface BatchFields {
  _geometryInfo: { start: number }[];
  _multiDrawStarts: Int32Array;
  _multiDrawCounts: Int32Array;
  _multiDrawCount: number;
  _multiDrawBytesPerElement: number;
  _indirectTexture: THREE.DataTexture;
}
const fields = (batch: THREE.Object3D) => batch as unknown as BatchFields;
const clip = new THREE.Matrix4(), view = new THREE.Matrix4(), frustum = new THREE.Frustum();
const tint = new THREE.Color();
const eye = new THREE.Vector3();

/** One packed library per course and one draw per visible chunk. Keeping
 * the chunk origin preserves both local precision and the seed of every
 * light. Load before the first shader preparation, never during a draw. */
export class JoineryLibrary {
  private readonly owner: THREE.BatchedMesh;
  readonly pieces = new Map<RoadModel, Piece>();
  constructor(models: ReadonlyMap<RoadModel, THREE.BufferGeometry>, material: THREE.Material) {
    const parts = [...models].filter(([, g]) => g.index && g.hasAttribute('joineryLight'))
      .map(([name, g]) => {
        const detail = prepareStreetDetail(g);
        const levels: FacedLevel[] = detail?.levels.map(l=>({...l})) ?? [{ start:0, count:g.index!.count, error:0 }];
        const faces = joineryFaces(g.attributes.position!, detail?.packed ?? g.index!, levels);
        return { name, g, detail, faces, levels };
      });
    const vertices = parts.reduce((n, p) => n + p.g.attributes.position!.count, 0);
    const indices = parts.reduce((n, p) => n + p.faces.size, 0);
    const owner = this.owner = new THREE.BatchedMesh(1, vertices, indices, material);
    owner.customDepthMaterial = new THREE.MeshDepthMaterial();
    prepareJoineryRuns(material);
    prepareJoineryRuns(owner.customDepthMaterial);
    for (const { name, g, detail, faces, levels } of parts) {
      // Reserve the extra indices after the full surface. Three's geometry
      // record still describes just that surface for raycasts and bounds.
      const id = owner.addGeometry(g, -1, faces.size);
      const { indexStart, vertexStart } = owner.getGeometryRangeAt(id)!;
      const out = owner.geometry.index!.array;
      if (detail) {
        for (let i = g.index!.count; i < detail.packed.count; i++)
          out[indexStart + i] = vertexStart + detail.packed.array[i]!;
      }
      let cursor = indexStart + (detail?.packed.count ?? g.index!.count);
      for (const chunk of faces.chunks) for (let i=0; i<chunk.length; ++i) out[cursor++] = vertexStart + chunk[i]!;
      for (const level of levels) {
        level.start += indexStart;
        if (level.faces) for (const range of level.faces) if (range) range.start += indexStart;
      }
      if (!g.boundingSphere) g.computeBoundingSphere();
      this.pieces.set(name, { geometryId: id, levels, sphere: g.boundingSphere! });
    }
    // The grain and the chamfer are flat values that differ between a triangle's corners. Every range above holds whole triangles.
    keepLastCorner(owner.geometry.index);
  }

  build(blocks: readonly Block[]) {
    const count = blocks.reduce((n, b) => n + b.placements.length, 0);
    const batch = new JoineryChunk(this.owner, count);
    for (const { name, placements } of blocks) {
      const piece = this.pieces.get(name)!;
      for (const p of placements) batch.put(piece, p);
    }
    return batch;
  }
  dispose() { this.owner.customDepthMaterial?.dispose(); this.owner.dispose(); }
}

class JoineryChunk extends THREE.BatchedMesh {
  private readonly runs = new JoineryRuns(fields(this)._multiDrawStarts, fields(this)._multiDrawCounts);
  private readonly empty = this.geometry;
  private readonly entries: Entry[] = [];
  constructor(library: THREE.BatchedMesh, count: number) {
    super(count, 0, 0, library.material);
    this.geometry = library.geometry;
    this.customDepthMaterial = library.customDepthMaterial;
    fields(this)._geometryInfo = fields(library)._geometryInfo;
    this.name = 'Wayside / gallery and shop joinery';
    this.userData.sharedGeometry = this.userData.soraWarm = true;
    this.receiveShadow = this.castShadow = true;
    this.sortObjects = false;
    this.boundingSphere = new THREE.Sphere();
  }
  put(piece: Piece, placement: Placement) {
    const i = this.addInstance(piece.geometryId);
    this.setMatrixAt(i, placement.matrix);
    this.setColorAt(i, tint.set(placement.paint ?? '#ffffff'));
    const sphere = piece.sphere.clone().applyMatrix4(placement.matrix);
    this.boundingSphere!.union(sphere);
    const local = placement.matrix.clone().invert(), e = local.elements, p = piece.sphere.center;
    e[12] -= p.x; e[13] -= p.y; e[14] -= p.z;
    // Three flips winding per mesh, never per batched placement.
    if (placement.matrix.determinant() < 0) local.multiplyScalar(-1);
    this.entries.push({ levels: piece.levels, sphere, scale: placement.matrix.getMaxScaleOnAxis(),
      local, radius: piece.sphere.radius });
  }

  // Three also calls this for shadow cameras. Each pass gets a fresh
  // frustum and LOD, even when the beauty camera is facing the other way.
  override onBeforeRender(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera,
    geometry: THREE.BufferGeometry, material: THREE.Material, group: THREE.Group) {
    this.runs.reset();
    if ((camera as THREE.ArrayCamera).isArrayCamera || (material as THREE.MeshBasicMaterial).wireframe)
      return super.onBeforeRender(renderer, scene, camera, geometry, material, group);
    const f = fields(this), bytes = geometry.index!.array.BYTES_PER_ELEMENT;
    const ids = f._indirectTexture.image.data as unknown as Uint32Array;
    view.multiplyMatrices(camera.matrixWorldInverse, this.matrixWorld);
    clip.multiplyMatrices(camera.projectionMatrix, view);
    frustum.setFromProjectionMatrix(clip, camera.coordinateSystem, camera.reversedDepth);
    const e = view.elements, focal = focalPixels(renderer, camera);
    const parallel = (camera as THREE.OrthographicCamera).isOrthographicCamera;
    clip.copy(view).invert();
    if (parallel) eye.setFromMatrixColumn(clip,2);
    else eye.setFromMatrixPosition(clip);
    const runs = this.runs.enabled(renderer, material) ? this.runs : null;
    let count = 0, dirty = false;
    for (let i = 0; i < this.entries.length; ++i) {
      const { sphere, scale, levels, local, radius } = this.entries[i]!;
      if (!frustum.intersectsSphere(sphere)) continue;
      const p = sphere.center;
      const near = parallel ? 1 : -(e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]) - sphere.radius;
      const detail = streetLevel(levels, near / scale, focal);
      const level = near < 8 && !parallel ? detail : visibleFaces(detail,local,eye,parallel,radius,material.side,!!runs);
      if (!level.count) continue;
      const start = level.start * bytes;
      const slot = runs ? runs.append(i, start, level.count) : count;
      if (slot >= 0 && ids[slot] !== i) { ids[slot] = i; dirty = true; }
      f._multiDrawStarts[count] = start;
      f._multiDrawCounts[count] = level.count;
      count++;
    }
    if (dirty) f._indirectTexture.needsUpdate = true;
    f._multiDrawCount = count;
    f._multiDrawBytesPerElement = bytes;
  }

  override dispose() {
    // BatchedMesh.dispose() releases its own geometry unconditionally.
    // Only the library releases the buffers shared by the other chunks.
    this.geometry = this.empty;
    super.dispose();
    return this;
  }
}

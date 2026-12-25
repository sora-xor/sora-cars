import * as THREE from 'three';
import { barkThin, natureUniforms } from '../real/nature-trees';

// At Tamozawa a single planting extends across the whole 220 m property.
// Its block sphere can cover every face of the 160 m reflection cube.
// Keep the full, stable planting for template selection and shadow caching.
const projection = new THREE.Matrix4(), view = new THREE.Frustum(), placement = new THREE.Matrix4();
const template = new THREE.Box3(), translated = new THREE.Box3(), point = new THREE.Vector3();
// Bark has sway only. WIND_GLSL caps its displacement at (.8, 0, .6)
// times (.62 + .28) * .075 * 1.6 * 4, before the planting transform.
const barkSway = new THREE.Vector3(.35, .01, .27);
const stands = new WeakMap<THREE.InstancedMesh, Stand>();
const envelopes = new WeakMap<THREE.BufferGeometry, THREE.Box3>();
type Stand = { geometry?: THREE.BufferGeometry; version: number; boxes: THREE.Box3[]; packed?: TreePacking };

/** Cover the deformation in nature-trees.ts before applying each planting
 * matrix. Lateral branch trimming only moves towards the stem. The crown
 * can also contract to its haSite, drop .65 m and sway by .137 m per gust
 * unit. A twig can widen to pixels/cut times its original radius before
 * fading out. Use all copies if the live settings exceed this envelope. */
function envelope(g: THREE.BufferGeometry) {
  const prior = envelopes.get(g);
  if (prior) return prior;
  if (!g.boundingBox) g.computeBoundingBox();
  const tubes = g.attributes.natureBarkRadius, positions = g.attributes.position;
  if (tubes && positions && !g.attributes.haSite) {
    // BARK_THIN_GLSL changes a radius r to between zero and 5r.
    // Bound each vertex separately so a wide root never enlarges the
    // entire crown. The offset follows a unit normal in either direction.
    const box = g.boundingBox!.clone();
    for (let i = 0; i < tubes.count; ++i) {
      const pad = 4 * tubes.getX(i);
      if (pad <= 0) continue;
      point.fromBufferAttribute(positions, i);
      box.expandByPoint(point.addScalar(-pad));
      box.expandByPoint(point.addScalar(2 * pad));
    }
    box.expandByVector(barkSway);
    envelopes.set(g, box);
    return box;
  }
  template.copy(g.boundingBox!);
  template.expandByPoint(point.set(0, template.min.y, 0));
  const sites = g.attributes.haSite;
  if (sites) for (let i = 0; i < sites.count; ++i)
    if (sites.getW(i) < 0) template.expandByPoint(point.fromBufferAttribute(sites, i).multiplyScalar(32));
  let radius = 0;
  if (tubes) for (let i = 0; i < tubes.count; ++i) radius = Math.max(radius, tubes.getX(i));
  const padded = template.clone().expandByScalar(1.3 + 4 * radius);
  envelopes.set(g, padded);
  return padded;
}

function measure(stand: Stand, mesh: THREE.InstancedMesh) {
  const padded = envelope(mesh.geometry);
  for (let i = 0; i < mesh.count; ++i) {
    mesh.getMatrixAt(i, placement);
    const box = stand.boxes[i] ??= new THREE.Box3();
    box.copy(padded).applyMatrix4(placement).expandByScalar(.025);
  }
  stand.boxes.length = mesh.count;
  stand.version = mesh.instanceMatrix.version;
  stand.geometry = mesh.geometry;
}

function bounded() {
  return Math.abs(natureUniforms.natureWind.value) <= 4 && barkThin.pixels.value <= 1 && barkThin.cut.value >= .2;
}

// The villa stands run along the boundary and back into the garden. A
// reflection face can see a few scattered trees among hundreds. Compress
// interior gaps before Three uploads the instance attributes. A prefix
// alone costs no upload and remains the normal path for compact rows.
class TreePacking {
  readonly slots: Uint32Array;
  private readonly fields;
  full = 0;

  constructor(readonly mesh: THREE.InstancedMesh) {
    this.slots = new Uint32Array(mesh.instanceMatrix.count);
    const fields = [mesh.instanceMatrix];
    if (mesh.instanceColor) fields.push(mesh.instanceColor);
    this.fields = fields.map(attribute => ({
      attribute, source: attribute.array, scratch: new Float32Array(attribute.array.length),
    }));
  }

  select(boxes: THREE.Box3[]) {
    let count = 0;
    for (let i = 0; i < boxes.length; i++)
      if (view.intersectsBox(boxes[i]!)) this.slots[count++] = i;
    if (!count || this.slots[count-1]! + 1 - count < 4) return false;
    this.full = this.mesh.count;
    this.mesh.count = count;
    for (const { attribute, source, scratch } of this.fields) {
      const stride = attribute.itemSize;
      let end = 0;
      for (let i = 0; i < count; i++) {
        const start = this.slots[i]! * stride;
        for (let j = start; j < start + stride; j++) scratch[end++] = source[j]!;
      }
      attribute.array = scratch;
      attribute.needsUpdate = true;
    }
    return true;
  }

  restore() {
    this.mesh.count = this.full;
    this.full = 0;
    for (const { attribute, source } of this.fields) {
      attribute.array = source;
      attribute.needsUpdate = true;
    }
    // Only our copy changed. The original planting still fits its boxes.
    stands.get(this.mesh)!.version = this.mesh.instanceMatrix.version;
  }
}

export function packedTrees(mesh: THREE.InstancedMesh) { return !!stands.get(mesh)?.packed?.full; }

export class TreeLens {
  private readonly active: TreePacking[] = [];

  select(mesh: THREE.InstancedMesh, camera: THREE.Camera, combined = false) {
    if (!mesh.visible || mesh.count < 16 || !mesh.layers.test(camera.layers) || !bounded() ||
        (camera as THREE.ArrayCamera).isArrayCamera) return;
    let stand = stands.get(mesh);
    if (!stand) {
      if (!combined || !(mesh.geometry.attributes.haSite || mesh.geometry.attributes.natureBarkRadius)) return;
      stands.set(mesh, stand = { version: -1, boxes: [] });
    }
    if (stand.packed?.full) return;
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    view.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth);
    if (mesh.boundingSphere && !view.intersectsSphere(mesh.boundingSphere)) return;
    if (stand.geometry !== mesh.geometry || stand.version !== mesh.instanceMatrix.version || stand.boxes.length !== mesh.count)
      measure(stand, mesh);
    const packed = stand.packed ??= new TreePacking(mesh);
    if (packed.select(stand.boxes)) this.active.push(packed);
  }

  end() {
    for (const packed of this.active) packed.restore();
    this.active.length = 0;
  }
}

/** The unmerged batch and a packet inside a shared draw both use the same
 * boxes. The latter has folded the block's translation into each instance. */
export function treePrefix(mesh: THREE.InstancedMesh, frustum: THREE.Frustum, offset?: THREE.Vector3) {
  const stand = stands.get(mesh);
  if (!stand || stand.packed?.full || !bounded()) return mesh.count;
  if (stand.geometry !== mesh.geometry || stand.version !== mesh.instanceMatrix.version || stand.boxes.length !== mesh.count)
    measure(stand, mesh);
  for (let i = mesh.count - 1; i >= 0; --i) {
    const box = stand.boxes[i]!;
    if (frustum.intersectsBox(offset ? translated.copy(box).translate(offset) : box)) return i + 1;
  }
  return 0;
}

export function cullTreeStand(mesh: THREE.InstancedMesh) {
  if (mesh.count < 16 || !mesh.boundingSphere || mesh.boundingSphere.radius < 64 ||
      !(mesh.geometry.attributes.haSite || mesh.geometry.attributes.natureBarkRadius) ||
      mesh.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender ||
      mesh.onBeforeShadow !== THREE.Object3D.prototype.onBeforeShadow ||
      mesh.onAfterRender !== THREE.Object3D.prototype.onAfterRender ||
      mesh.onAfterShadow !== THREE.Object3D.prototype.onAfterShadow) return;
  const stand: Stand = { version: -1, boxes: [] };
  stands.set(mesh, stand);
  measure(stand, mesh);
  let count = mesh.count;
  const limit = (camera: THREE.Camera) => {
    count = mesh.count;
    if ((camera as THREE.ArrayCamera).isArrayCamera) return;
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    view.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth);
    mesh.count = treePrefix(mesh, view);
  };
  mesh.onBeforeRender = (_renderer, _scene, camera) => limit(camera);
  mesh.onBeforeShadow = (_renderer, _object, _camera, shadow) => limit(shadow);
  mesh.onAfterRender = mesh.onAfterShadow = () => { mesh.count = count; };
}

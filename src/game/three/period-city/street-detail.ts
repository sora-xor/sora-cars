import * as THREE from 'three';
import { keepLastCorner } from '../flat-corner';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { MAX_PIXEL_ERROR, type DetailLevel } from '../detail-levels';
import { shopFaceRanges, shopView, type ShopFaces } from './shop-faces';

/** The surface meshes are split at every timber edge, paint seam and
 * opening. Reuse their original vertices and only store alternate indices.
 * The meshes are in metres, so all error bounds below are absolute. */
export interface StreetDetail {
  readonly levels: readonly DetailLevel[];
  readonly packed: THREE.BufferAttribute;
  readonly shadowOffset?: number;
  readonly faces?: ShopFaces;
}

export const simplifierReady = MeshoptSimplifier.ready.catch(() => undefined);

// Measure directly against the source each time. Protect the light sources,
// louvres and paint changes through vertex attributes. No pruning of islands.
export function prepareStreetDetail(g: THREE.BufferGeometry,
  tolerances: readonly number[] = [.012, .031, .077, .16]): StreetDetail | undefined {
  const index = g.getIndex(), { position, normal, color, _finish } = g.attributes;
  if (!MeshoptSimplifier.supported || !index || index.count < 900 || g.groups.length ||
      !position || !normal || !color || !_finish || position.itemSize !== 3 ||
      !(position instanceof THREE.BufferAttribute) || !(position.array instanceof Float32Array)) return;
  const surface = g.attributes._surface;
  const stride = surface ? 12 : 9;
  const weights = [.036,.036,.036, .067,.067,.067, .1,.1,.23];
  if (surface) weights.push(.16,.16,.32);
  const attributes = new Float32Array(position.count * stride);
  for (let i = 0, j = 0; i < position.count; ++i) {
    attributes[j++] = normal.getX(i); attributes[j++] = normal.getY(i); attributes[j++] = normal.getZ(i);
    attributes[j++] = color.getX(i); attributes[j++] = color.getY(i); attributes[j++] = color.getZ(i);
    attributes[j++] = _finish.getX(i); attributes[j++] = _finish.getY(i); attributes[j++] = _finish.getZ(i);
    if (surface) {
      // Preserve both the atlas print and its UV seam on labels and shades.
      attributes[j++] = surface.getX(i); attributes[j++] = surface.getY(i); attributes[j++] = surface.getZ(i);
    }
  }
  const source = new Uint32Array(index.array);
  const levels: DetailLevel[] = [{ start: 0, count: source.length, error: 0 }];
  const parts: Uint32Array[] = [source];
  let length = source.length;
  const target = Math.max(24, Math.floor(source.length * .018) * 3);
  for (const tolerance of tolerances) {
    const [part, error] = MeshoptSimplifier.simplifyWithAttributes(source, position.array, 3,
      attributes, stride, weights, null, target,
      tolerance, ['Permissive', 'ErrorAbsolute']);
    if (part.length < 3 || !Number.isFinite(error)) break;
    if (part.length < .84 * parts.at(-1)!.length) {
      levels.push({ start: length, count: part.length, error: Math.max(error, .005) });
      parts.push(part);
      length += part.length;
    }
    if (part.length <= target) break;
  }
  if (parts.length === 1) return;
  const packed = position.count >= 65535 ? new Uint32Array(length) : new Uint16Array(length);
  for (const [i, part] of parts.entries()) packed.set(part, levels[i]!.start);
  return { levels, packed: new THREE.BufferAttribute(packed, 1) };
}

const size = new THREE.Vector2();
/** Pixels per metre at unit camera depth, including zoom and the actual
 * resolution of each reflection, rear camera or full-resolution draw. */
export function focalPixels(renderer: THREE.WebGLRenderer, camera: THREE.Camera): number {
  const target = renderer.getRenderTarget();
  if (!target) renderer.getDrawingBufferSize(size);
  const height = target?.height ?? size.y, width = target?.width ?? size.x;
  const p = camera.projectionMatrix.elements;
  if (!(height > 0)) return Infinity;
  if ((camera as THREE.OrthographicCamera).isOrthographicCamera)
    return .5 * Math.max(width * Math.abs(p[0]), height * Math.abs(p[5]));
  // Three's cube cameras intentionally use a negative 90° field of view.
  // Both signs project the same distance in pixels.
  return (camera as THREE.PerspectiveCamera).isPerspectiveCamera ? height * .5 * Math.abs(p[5]) : Infinity;
}

export function streetLevel(levels: readonly DetailLevel[], depth: number, focal: number): DetailLevel {
  if (depth > 0 && focal > 0) {
    const error = MAX_PIXEL_ERROR * depth / focal;
    for (let i = levels.length - 1; i > 0; --i) if (levels[i]!.error <= error) return levels[i]!;
  }
  return levels[0]!;
}

// The remaining models have their own materials. Several chunks share each
// model and its packed indices. Keep the source count for later chunk builds.
const instanced = new WeakMap<THREE.BufferGeometry, StreetDetail>();

export function prepareStreetInstances(g: THREE.BufferGeometry, close = false) {
  if (instanced.has(g)) return;
  try {
    const detail = prepareStreetDetail(g, close ? [.005, .009, .02, .04] : [.014, .044, .11]);
    if (detail) instanced.set(g, detail);
    if (detail && g.hasAttribute('joineryLight')) keepLastCorner(detail.packed);
  } catch (error) {
    console.warn('Keeping original street fitting', error);
  }
}

/** Opaque shops have separate vertices for each paint, UV and normal seam.
 * A plain depth shader only reads position. Append a parallel index range
 * for every existing level with those exact positions shared. Never round,
 * change the triangle order or touch the visible material's indices. */
export function prepareShopDepth(g: THREE.BufferGeometry) {
  const p = g.attributes.position, detail = instanced.get(g);
  const index = detail?.packed ?? g.index;
  if (!index || index.count < 3000 || g.groups.length || detail?.shadowOffset ||
      !(p instanceof THREE.BufferAttribute) || p.itemSize !== 3 || p.normalized ||
      !(p.array instanceof Float32Array) || g.morphAttributes.position) return;
  const bits = new Uint32Array(p.array.buffer, p.array.byteOffset, p.array.length);
  const slots = new Int32Array(THREE.MathUtils.ceilPowerOfTwo(2 * p.count)).fill(-1);
  const remap = new Uint32Array(p.count);
  let matches = 0;
  for (let i = 0; i < p.count; ++i) {
    const x = bits[3*i]!, y = bits[3*i+1]!, z = bits[3*i+2]!;
    const hash = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
    let slot = (hash ^ (hash >>> 16)) & (slots.length - 1);
    while (slots[slot]! >= 0) {
      const j = slots[slot]! * 3;
      if (bits[j] === x && bits[j+1] === y && bits[j+2] === z) break;
      slot = (slot + 1) & (slots.length - 1);
    }
    if (slots[slot]! < 0) slots[slot] = i;
    else ++matches;
    remap[i] = slots[slot]!;
  }
  if (matches < p.count / 5) return;
  const n = index.count;
  const out = p.count >= 65535 ? new Uint32Array(2*n) : new Uint16Array(2*n);
  out.set(index.array);
  for (let i = 0; i < n; ++i) out[n+i] = remap[out[i]!]!;
  instanced.set(g, { levels: detail?.levels ?? [{ start: 0, count: n, error: 0 }],
    packed: new THREE.BufferAttribute(out, 1), shadowOffset: n });
}

/** Prepare after depth ranges, before the shared index is first uploaded. */
export function prepareShopFaces(g: THREE.BufferGeometry) {
  const detail = instanced.get(g), index = detail?.packed ?? g.index, p = g.attributes.position;
  if (detail?.faces || !index || index.count < 3000 || g.groups.length || g.morphAttributes.position ||
      !(p instanceof THREE.BufferAttribute) || !(p.array instanceof Float32Array) || p.itemSize !== 3) return;
  const levels = detail?.levels ?? [{ start: 0, count: index.count, error: 0 }];
  const cuts = shopFaceRanges(p, index, levels);
  if (!cuts) return;
  if (!g.boundingBox) g.computeBoundingBox();
  instanced.set(g, { ...detail, levels, ...cuts });
}

export function streetTriangles(g: THREE.BufferGeometry): number {
  return (instanced.get(g)?.levels[0]?.count ?? g.index?.count ?? g.attributes.position?.count ?? 0) / 3;
}

const cameraSpace = new THREE.Matrix4(), transform = new THREE.Matrix4(), bound = new THREE.Sphere();
const clip = new THREE.Matrix4(), view = new THREE.Frustum();
/** Select the range for the nearest visible copy. Three has already
 * uploaded the instance attributes when a draw starts, so we can shorten
 * the draw but must leave matrices and their paired tints in place.
 * Each subsequent pass starts with the full list, including shadows. */
export function useStreetInstances(mesh: THREE.InstancedMesh, motion?: () => number, boxes?: readonly THREE.Box3[]) {
  const g = mesh.geometry, detail = instanced.get(g);
  if (!detail && !boxes) return;
  if (!g.boundingSphere) g.computeBoundingSphere();
  const source = detail?.levels[0], original = g.boundingSphere!;
  let count = 0;
  const select = (renderer: THREE.WebGLRenderer, camera: THREE.Camera, paint?: THREE.Material) => {
    count = mesh.count;
    if (detail && source) {
      if (g.index !== detail.packed) g.setIndex(detail.packed);
      g.setDrawRange(0, source.count);
    }
    if (!count || (!detail && count === 1) || (camera as THREE.ArrayCamera).isArrayCamera) return;
    const parallel = (camera as THREE.OrthographicCamera).isOrthographicCamera;
    const focal = detail ? focalPixels(renderer, camera) : 1;
    if (!Number.isFinite(focal)) return;
    cameraSpace.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
    clip.multiplyMatrices(camera.projectionMatrix, cameraSpace);
    view.setFromProjectionMatrix(clip, camera.coordinateSystem, camera.reversedDepth);
    // Slots outside the main camera are still available to every probe,
    // reverse view and shadow camera. Only trim this draw's trailing slots.
    if (boxes && boxes.length >= count) {
      while (mesh.count && !view.intersectsBox(boxes[mesh.count-1]!)) --mesh.count;
    }
    if (!detail || !mesh.count) return;
    const e = cameraSpace.elements, radius = original.radius + (motion?.() ?? 0);
    const modelScale = mesh.matrixWorld.getMaxScaleOnAxis();
    let nearest = Infinity, visibleEnd = 0;
    // A mirrored projection can reverse face winding. Standard perspective
    // and cube lenses preserve it even when both focal lengths are negative.
    const projection = camera.projectionMatrix.elements;
    let mask = detail.faces && paint instanceof THREE.MeshStandardMaterial && paint.side === THREE.FrontSide &&
      !paint.wireframe && !paint.displacementMap && !paint.transparent && !motion && g.boundingBox &&
      (camera as THREE.PerspectiveCamera).isPerspectiveCamera && projection[0] * projection[5] > 0 &&
      !projection[1] && !projection[4] && projection[11] === -1 && projection[15] === 0 ? 7 : 0;
    // Retain the same nearest-sphere LOD as the untrimmed draw.
    for (let i = 0; i < count; ++i) {
      mesh.getMatrixAt(i, transform);
      if (mask && i < mesh.count) mask &= shopView(cameraSpace, transform, g.boundingBox!);
      const scale = transform.getMaxScaleOnAxis();
      bound.center.copy(original.center).applyMatrix4(transform);
      bound.radius = radius * scale;
      if (!view.intersectsSphere(bound)) continue;
      visibleEnd = i + 1;
      const p = bound.center;
      const depth = parallel ? 1 : -(e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]) - bound.radius * modelScale;
      nearest = Math.min(nearest, depth / scale);
    }
    mesh.count = Math.min(mesh.count, visibleEnd);
    const level = streetLevel(detail.levels, nearest, focal * modelScale);
    // All copies must agree on the cut. Mixed views use the original level.
    const ranges = mask ? detail.faces?.get(level) : undefined;
    const oblique = ranges?.[mask & 6], front = ranges?.[mask & 1];
    const range = oblique && (!front || oblique.count < front.count) ? oblique : front ?? level;
    g.setDrawRange(range.start, range.count);
  };
  mesh.onBeforeRender = (renderer, _scene, camera, _geometry, material) => select(renderer, camera, material);
  mesh.onBeforeShadow = (renderer, _scene, _camera, shadow, geometry, depth) => {
    select(renderer, shadow);
    if (detail?.shadowOffset && geometry === g && !mesh.customDepthMaterial &&
        depth instanceof THREE.MeshDepthMaterial && !depth.displacementMap &&
        !depth.alphaTest && !depth.alphaHash && !depth.wireframe &&
        depth.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) {
      g.setDrawRange(detail.shadowOffset + g.drawRange.start, g.drawRange.count);
    }
  };
  mesh.onAfterShadow = mesh.onAfterRender = () => {
    mesh.count = count;
    if (source) g.setDrawRange(0, source.count);
  };
}

import * as THREE from 'three';
import type { DetailLevel } from '../detail-levels';

type Range = Pick<DetailLevel, 'start' | 'count'>;
export type ShopFaces = Map<DetailLevel, (Range | undefined)[]>;

// Local -Z faces the pavement. Restrict the direction from *every* point
// in the model to the eye, using the nearest and furthest box planes.
// Bits 1, 2 and 4 mean front, oblique right and oblique left respectively.
const inverse = new THREE.Matrix4();
export function shopView(space: THREE.Matrix4, placement: THREE.Matrix4, box: THREE.Box3) {
  inverse.multiplyMatrices(space, placement);
  if (!(inverse.determinant() > 0)) return 0;
  const e = inverse.invert().elements, { min, max } = box;
  const front = min.z - e[14]!;
  if (front < .2) return 0;
  const y = Math.max(max.y - e[13]!, e[13]! - min.y);
  const x = e[12]!, extent = Math.max(max.x - x, x - min.x);
  const side = Math.max(min.x - x, x - max.x);
  let mask = extent < 12 * front && y < 4 * front ? 1 : 0;
  if (side > .2 && extent < 14 * front && max.z - e[14]! < 2.2 * side && y < .85 * side)
    mask |= x > max.x ? 2 : 4;
  return mask;
}

/** Append subsets of each existing level in exact source order. For
 * each viewing region, maximise the triangle normal's dot with the eye
 * vector. Drop only strictly negative results, with a margin for rounding.
 * Painted normals, UV seams, depth-only indices and LOD are untouched. */
export function shopFaceRanges(position: THREE.BufferAttribute, index: THREE.BufferAttribute, levels: readonly DetailLevel[]) {
  const src = index.array, faces: ShopFaces = new Map();
  const length = levels.reduce((n, l) => n + l.count, 0);
  const out = position.count >= 65535 ? new Uint32Array(src.length + length*3) : new Uint16Array(src.length + length*3);
  out.set(src);
  let cursor = src.length;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const level of levels) {
    const ranges: (Range | undefined)[] = [];
    const masks = new Uint8Array(level.count / 3);
    for (let j = 0; j < masks.length; ++j) {
      const i = level.start + 3*j;
      a.fromBufferAttribute(position, src[i]!);
      b.fromBufferAttribute(position, src[i+1]!);
      c.fromBufferAttribute(position, src[i+2]!);
      const { x, y, z } = b.sub(a).cross(c.sub(a));
      const margin = .025 * (Math.abs(x) + Math.abs(y) + Math.abs(z));
      // Front vectors divided by -dz are ([-12,12], [-4,4], -1).
      if (12*Math.abs(x) + 4*Math.abs(y) - z < -margin) masks[j] = 1;
      // Oblique vectors divided by |dx| are (±1, [-.85,.85], [-2.2,-1/14]).
      const rest = .85*Math.abs(y) + Math.max(-2.2*z, -z/14) + margin;
      if (rest + x < 0) masks[j] |= 2;
      if (rest - x < 0) masks[j] |= 4;
    }
    for (const bit of [1, 2, 4]) {
      const start = cursor;
      for (let j = 0; j < masks.length; ++j) if (!(masks[j]! & bit)) {
        const i = level.start + 3*j;
        out[cursor++] = src[i]!;
        out[cursor++] = src[i+1]!;
        out[cursor++] = src[i+2]!;
      }
      if (cursor - start < .94*level.count) ranges[bit] = { start, count: cursor - start };
      else cursor = start;
    }
    if (ranges.length) faces.set(level, ranges);
  }
  return faces.size ? { faces, packed: new THREE.BufferAttribute(out.slice(0, cursor), 1) } : undefined;
}

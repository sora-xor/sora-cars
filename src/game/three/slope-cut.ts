import type { TerrainPose } from './terrain';

// Three 2 m steps in a 6 m hillside cell. Keep the original diagonal at both
// scales so the uncut surface is identical, even along a neighbouring tile.
const DIV = 3;
type Point = Pick<TerrainPose, 'x' | 'y' | 'z'>;
type Extra = Point & { lawn: number };

/** Limit the ground under the two actual road triangles and the two gutter
 * triangles per span. A 6 m hillside facet can bridge two levels of a hairpin
 * even when every sampled ground point is on the correct side of the road. */
export function slopeCut(poses: readonly TerrainPose[], x0: number, z0: number, step: number, rows: number) {
  const pitch = step / DIV, stride = rows * DIV + 1;
  const limits = new Map<number, number>();
  const corner = (at: TerrainPose, side: number, extra: number): Point => {
    const offset = side * (at.width + extra);
    return { x: (at.x + Math.cos(at.heading) * offset - x0) / pitch,
      z: (at.z - Math.sin(at.heading) * offset - z0) / pitch, y: at.y - (extra ? .015 : 0) };
  };
  function protect(a: Point, b: Point, c: Point) {
    const bx = b.x - a.x, bz = b.z - a.z, cx = c.x - a.x, cz = c.z - a.z;
    const det = bx * cz - bz * cx;
    if (!det) return;
    const dx = ((b.y - a.y) * cz - (c.y - a.y) * bz) / det;
    const dz = ((c.y - a.y) * bx - (b.y - a.y) * cx) / det;
    const minX = Math.floor(Math.min(a.x, b.x, c.x)), maxX = Math.ceil(Math.max(a.x, b.x, c.x));
    const minZ = Math.floor(Math.min(a.z, b.z, c.z)), maxZ = Math.ceil(Math.max(a.z, b.z, c.z));
    // Test each square against the three inward half-planes. Its bounding box
    // already accounts for the other two separating axes.
    const outside = (u: Point, v: Point, i: number, j: number) => {
      const ex = v.x - u.x, ez = v.z - u.z;
      return Math.sign(det) * (ex * (j + .5 - u.z) - ez * (i + .5 - u.x)) < -.5 * (Math.abs(ex) + Math.abs(ez));
    };
    for (let i = minX; i < maxX; i++) for (let j = minZ; j < maxZ; j++) {
      if (outside(a, b, i, j) || outside(b, c, i, j) || outside(c, a, i, j)) continue;
      // Bounding every corner against this plane bounds the entire overlap.
      // Near a folded, almost vertical end use the lower end elevation instead.
      for (let x = i; x <= i + 1; x++) for (let z = j; z <= j + 1; z++) {
        const h = Math.abs(dx) + Math.abs(dz) > pitch ? Math.min(a.y, b.y, c.y) : a.y + dx * (x - a.x) + dz * (z - a.z);
        const key = x * stride + z;
        if (h - .075 < (limits.get(key) ?? Infinity)) limits.set(key, h - .075);
      }
    }
  }
  for (let i = 1; i < poses.length; i++) for (const extra of [0, 1.65]) {
    const a = poses[i - 1]!, b = poses[i]!;
    const left = corner(a, -1, extra), right = corner(a, 1, extra);
    const nextLeft = corner(b, -1, extra), nextRight = corner(b, 1, extra);
    protect(left, nextRight, right); protect(left, nextLeft, nextRight);
  }

  return (ti: number, tj: number, width: number, depth: number, heights: Float32Array, lawns: Float32Array) => {
    const indices: number[] = [], extra: Extra[] = [];
    const added = new Map<number, number>();
    const nodes = new Uint32Array((DIV + 1) ** 2);
    for (let i = 0; i < width - 1; i++) for (let j = 0; j < depth - 1; j++) {
      const a = i * depth + j, b = a + depth, c = a + 1, d = b + 1;
      if (![heights[a], heights[b], heights[c], heights[d]].every(Number.isFinite)) continue;
      const origin = ((ti + i) * stride + tj + j) * DIV;
      const sample = (data: Float32Array, u: number, v: number) => u + v <= DIV
        ? (data[a]! * (DIV - u - v) + data[b]! * u + data[c]! * v) / DIV
        : (data[d]! * (u + v - DIV) + data[b]! * (DIV - v) + data[c]! * (DIV - u)) / DIV;
      let split = false;
      for (let u = 0; u <= DIV && !split; u++) for (let v = 0; v <= DIV; v++) {
        const cap = limits.get(origin + u * stride + v);
        if (cap !== undefined && sample(heights, u, v) > cap) { split = true; break; }
      }
      if (!split) { indices.push(a, c, b, b, c, d); continue; }
      // Only cells that would break through the road gain geometry. A changed
      // boundary sample splits both adjacent cells, including across tile seams.
      for (let u = 0; u <= DIV; u++) for (let v = 0; v <= DIV; v++) {
        const key = origin + u * stride + v;
        let id = added.get(key);
        if (id === undefined) {
          id = heights.length + extra.length;
          added.set(key, id);
          extra.push({ x: x0 + (ti + i + u / DIV) * step, z: z0 + (tj + j + v / DIV) * step,
            y: Math.min(sample(heights, u, v), limits.get(key) ?? Infinity), lawn: sample(lawns, u, v) });
        }
        nodes[u * (DIV + 1) + v] = id;
      }
      for (let u = 0; u < DIV; u++) for (let v = 0; v < DIV; v++) {
        const k = u * (DIV + 1) + v, n = k + DIV + 1;
        indices.push(nodes[k]!, nodes[k + 1]!, nodes[n]!, nodes[n]!, nodes[k + 1]!, nodes[n + 1]!);
      }
    }
    return { indices, extra };
  };
}

import type { CityMaterialKey, CityMeshBuilder, Vec3 } from './geometry';
import { face } from './valley-bank';

const DOWN: Vec3 = [0, -1, 0];

/** Four long faces of a member. The section can rise, fan out and turn with the grader's centreline. */
export type Section = (x: number, y: number) => Vec3;
export function span(b: CityMeshBuilder, key: CityMaterialKey, a: Section, c: Section,
  x0: number, x1: number, y0: number, y1: number): void {
  const l = a(x0, y0), r = a(x1, y0), left = c(x0, y0), right = c(x1, y0);
  const out: Vec3 = [r[0] - l[0] + right[0] - left[0], 0, r[2] - l[2] + right[2] - left[2]];
  // A carriageway taper ends at one point on the lowered kerb. Collapse
  // the duplicate corners before computing a normal for that last wedge.
  function plane(p: Vec3, q: Vec3, u: Vec3, v: Vec3): Vec3[] {
    if (p[0] === v[0] && p[2] === v[2]) return [p, q, u];
    if (q[0] === u[0] && q[2] === u[2]) return [p, q, v];
    return [p, q, u, v];
  }
  face(b, key, plane(l, left, right, r), DOWN);
  face(b, key, plane(a(x0, y1), c(x0, y1), c(x1, y1), a(x1, y1)));
  face(b, key, [l, a(x0, y1), c(x0, y1), left], [-out[0], 0, -out[2]]);
  face(b, key, [r, a(x1, y1), c(x1, y1), right], out);
}

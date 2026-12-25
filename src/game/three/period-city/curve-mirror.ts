import { Vector3 } from 'three';
import type { CityMeshBuilder, Vec3 } from './geometry';
import type { PeriodSide } from './layout';

// A silver face stores the sphere centre in chunk space in place of a
// paint colour. Shift the altitude below the range of any metal pigment.
export const MIRROR_HEIGHT_BIAS = 2048;
export const MIRROR_ANCHOR_BIAS = 8192;

/** Convex traffic mirror on the outside of a mountain bend. All parts share
 * the chunk's metal draw, including the silvered face (realMetalShader). */
export function buildCurveMirror(b: CityMeshBuilder, x: number, side: PeriodSide, cutaway = false): void {
  const saved = b.metalAnchor;
  if (cutaway) {
    // The hood, post and glass must all fade at the same distance. Encode a
    // single pole position, outside the UV range of the ordinary metalwork.
    const base = b.world(new Vector3(x, 0, 0));
    b.metalAnchor = [base.x - b.originX + MIRROR_ANCHOR_BIAS, base.z - b.originZ];
  }
  try { dishAndPost(b, x, side); } finally { b.metalAnchor = saved; }
}

function dishAndPost(b: CityMeshBuilder, x: number, side: PeriodSide): void {
  const enamel = '#e56019', bracket = '#565153';
  b.tint(enamel).cylinder('metal', x, 0, 0, .044, 2.81, 10);
  b.tint(bracket).cylinder('metal', x, 0, 0, .075, .23, 10);
  for (const y of [1.28, 1.47]) b.tint('#e4d9ba').cylinder('metal', x, y, 0, .046, .09, 10, false);
  // Rear clamp and hinge. The post stays behind the entire dish, even at
  // the lower edge where the tilt brings the casing closest to the post.
  b.tint(bracket).cylinder('metal', x, 2.64, 0, .061, .16, 10);
  b.box('metal', x - .078, x + .078, 2.66, 2.76, -.15, .022, '');

  const axis = new Vector3(x, 2.72, 0), facing = new Vector3(-side * .55, -.08, -1).normalize();
  const right = new Vector3(0, 1, 0).cross(facing).normalize(), up = facing.clone().cross(right);
  const segments = 24, radius = .375, sphere = 1.06, seat = .21;
  const centre = axis.clone().addScaledVector(facing, seat - Math.sqrt(sphere ** 2 - radius ** 2));
  const offset = b.world(centre);
  const v = (p: Vector3): Vec3 => [p.x, p.y, p.z];
  const dir = (i: number) => {
    const angle = i * Math.PI * 2 / segments;
    return right.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle));
  };
  const ring = (r: number, depth: number, hood = 0) => Array.from({ length: segments }, (_, i) => {
    const out = dir(i);
    // The upper lip projects over the glass to shed rain.
    return v(axis.clone().addScaledVector(out, r).addScaledVector(facing, depth + hood * Math.max(0, 2 * out.y - 1)));
  });
  const tip = v(centre.clone().addScaledVector(facing, sphere));
  const inner = ring(radius / 2, seat + Math.sqrt(sphere ** 2 - (radius / 2) ** 2) - Math.sqrt(sphere ** 2 - radius ** 2));
  const lens = ring(radius, seat), seal = ring(.39, .221), rim = ring(.42, .233, .085);
  const shell = ring(.42, .15), back = v(axis.clone().addScaledVector(facing, .098));
  for (let i = 0; i < segments; i++) {
    const j = (i + 1) % segments, out = dir(i + .5);
    b.colour.setRGB(offset.x - b.originX, -MIRROR_HEIGHT_BIAS - offset.y, offset.z - b.originZ);
    b.face('metal', [tip, inner[i]!, inner[j]!], v(facing));
    b.face('metal', [inner[i]!, lens[i]!, lens[j]!, inner[j]!], v(facing));
    b.tint('#2a2725').face('metal', [lens[i]!, seal[i]!, seal[j]!, lens[j]!], v(facing));
    const lip = facing.clone().addScaledVector(out, -.4 - 2.8 * Math.max(0, 2 * out.y - 1)).normalize();
    b.tint(enamel).face('metal', [seal[i]!, rim[i]!, rim[j]!, seal[j]!], v(lip));
    b.face('metal', [rim[i]!, shell[i]!, shell[j]!, rim[j]!], v(out));
    b.tint('#c14b18').face('metal', [shell[i]!, back, shell[j]!], v(facing.clone().negate().addScaledVector(out, .125).normalize()));
  }
}

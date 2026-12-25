import { Matrix4, type BufferGeometry } from 'three';

type StemSection = { x: number; z: number; radius: number };
type StemProfile = { base: StemSection; tie: StemSection };
const stemProfiles = new WeakMap<BufferGeometry, StemProfile>();
const rootFrames = new WeakMap<BufferGeometry, Matrix4 | null>();

function trunkSides(bark: BufferGeometry) {
  const r = bark.getAttribute('natureBarkRadius');
  if (!r?.count) return 0;
  const sides = Math.round(Math.PI / Math.acos(r.getY(0)));
  return sides >= 3 && sides <= 32 ? sides : 0;
}

/** Sample the first tube of a near-detail street tree in its original, Y-up template space. */
export function measureTrunk(bark: BufferGeometry): StemProfile | null {
  const cached = stemProfiles.get(bark);
  if (cached) return cached;
  const p = bark.getAttribute('position'), r = bark.getAttribute('natureBarkRadius');
  const sides = trunkSides(bark);
  if (!p || !sides) return null;

  // Skip the duplicated UV seam. Averaging over the whole ring preserves the lean
  // and the flared shape of the root collar, including the irregular bark ridges.
  let ax = 0, ay = 0, az = 0, ar = 0, base: StemSection | undefined;
  for (let i = 0; i + sides < p.count; i += sides + 1) {
    let x = 0, y = 0, z = 0, radius = 0;
    for (let k = i; k < i + sides; k++) {
      x += p.getX(k); y += p.getY(k); z += p.getZ(k); radius += r.getX(k);
    }
    x /= sides; y /= sides; z /= sides; radius /= sides;
    if (i && y <= ay) return null;
    if (i && y >= 0) {
      const at = (h: number) => {
        const t = (h - ay) / (y - ay);
        return { x: ax + (x - ax) * t, z: az + (z - az) * t, radius: ar + (radius - ar) * t };
      };
      base ??= at(0);
      if (y >= 1.85) {
        const profile = { base, tie: at(1.85) };
        stemProfiles.set(bark, profile);
        return profile;
      }
    }
    ax = x; ay = y; az = z; ar = radius;
  }
  return null;
}

// On a crooked trunk even one ring can span both sides of the soil plane.
// Intersect the longitudinal edges at a common height and use the polygon's
// centroid and area-equivalent radius. The UV seam closes the polygon.
function horizontalSection(bark: BufferGeometry, sides: number, y: number): StemSection | null {
  const p = bark.getAttribute('position'), stride = sides + 1;
  if (!p || !sides) return null;
  let ax = 0, az = 0, area2 = 0, mx = 0, mz = 0;
  for (let k = 0; k <= sides; k++) {
    let i = k;
    while (i + stride < p.count && p.getY(i + stride) < y) i += stride;
    const j = i + stride;
    if (j >= p.count || p.getY(i) > y || p.getY(j) <= p.getY(i)) return null;
    const t = (y - p.getY(i)) / (p.getY(j) - p.getY(i));
    const x = p.getX(i) + t * (p.getX(j) - p.getX(i));
    const z = p.getZ(i) + t * (p.getZ(j) - p.getZ(i));
    const cross = ax * z - az * x;
    area2 += cross;
    mx += (ax + x) * cross;
    mz += (az + z) * cross;
    ax = x; az = z;
  }
  if (!(Math.abs(area2) > 1e-8)) return null;
  return { x: mx / (3 * area2), z: mz / (3 * area2), radius: Math.sqrt(Math.abs(area2) / (2 * Math.PI)) };
}

function fitRoot(bark: BufferGeometry) {
  const sides = trunkSides(bark);
  const soil = horizontalSection(bark, sides, 0);
  if (!soil) return null;
  // The upper .18 m of the .48 m Nebari collar tapers into the trunk.
  // Squat the buttresses, and tuck the shoulder just inside the bark so
  // only the raised flutes break through before the exposed surface roots.
  const shoulderY = .30;
  const height = soil.radius / .43;
  const shoulder = horizontalSection(bark, sides, shoulderY * height);
  if (!shoulder) return null;
  const width = Math.min(soil.radius / .236, shoulder.radius / .194);
  return new Matrix4().set(
    width, (shoulder.x - soil.x) / shoulderY, 0, soil.x,
    0, height, 0, -height * .016,
    0, (shoulder.z - soil.z) / shoulderY, width, soil.z,
    0, 0, 0, 1,
  );
}

/** Keep the feet level and shear the collar toward the leaning stem. */
export function rootTransform(bark: BufferGeometry, matrix: Matrix4, local: Matrix4): boolean {
  let fit = rootFrames.get(bark);
  if (fit === undefined) {
    fit = fitRoot(bark);
    rootFrames.set(bark, fit);
  }
  if (!fit) return false;
  local.multiplyMatrices(matrix, fit);
  return true;
}

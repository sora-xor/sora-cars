import type { ArcadeGroundField } from '../arcade-ground';
import { poseAt, type PeriodCityCourse } from './layout';

// Station 1860 on the Route 119 trace, less the 100 m lead-in. Distances in
// the gorge use this frame even where the road turns sharply left above it.
export const NIKKO_BASHI = 1760, NIKKO_HALF = 19;
export const SACRED = { x: 52, z: 17.1, turn: -.17 } as const;
export const NIKKO_WATER = -7;

// x upstream, then the two stone lips in the road bridge's frame. Tuck
// the north wall inside the curved exit of the smoothed race course.
const banks = [
  [-168, -64, -22], [-100, -56, -13], [-64, -43, -1], [-30, -29, 11],
  [-10, -19, 17.5], [0, -19, 18], [10, -18, 15.7], [14, -16.6, 16.5],
  [24, -11, 21], [40, -2, 28], [52, 3.4, 31.3], [62, 6.6, 34],
  [80, 11, 40], [110, 22, 52], [138, 37, 71], [158, 52, 86], [174, 69, 103],
  // Round the spur above the bridge so the channel disappears behind
  // the bank in the low view through the arch.
  [192, 93, 148], [208, 119, 177], [224, 147, 202],
  // Upstream the Daiya tracks the road on its left, then diverges
  // behind the last houses and the hall's parking area.
  [244, 170, 235], [260, 202, 267], [282, 238, 295], [302, 271, 326],
  [324, 300, 353], [362, 337, 387],
] as const;

export function daiyaBanks(x: number) {
  let i = 1;
  while (i < banks.length - 1 && x > banks[i]![0]) i++;
  const a = banks[i - 1]!, b = banks[i]!, t = (x - a[0]) / (b[0] - a[0]);
  return { south: a[1] + (b[1] - a[1]) * t, north: a[2] + (b[2] - a[2]) * t };
}

// The first bank is level with the bridge. Let the upstream bank rise
// gently, leaving the shops higher on the slope above the channel.
export const daiyaRise = (x: number) => Math.max(0, x - 171) * .051;

export function daiyaRoadside(p: number, side: number) {
  return p >= (side > 0 ? 1695 : 1730) && p < 1930;
}

// A nearest-station cut would turn across the river and climb the north
// bank with Route 120. Cut one continuous channel in world coordinates.
// Set the ground under the stone coping, feathering it into the hillside.
export function daiyaGround(field: ArcadeGroundField, course: PeriodCityCourse): ArcadeGroundField {
  const a = poseAt(course, NIKKO_BASHI), c = Math.cos(a.heading), s = Math.sin(a.heading);
  function sample(wx: number, wz: number) {
    const original = field.sample(wx, wz), dx = wx - a.x, dz = wz - a.z;
    if (original.height === null || Math.abs(dx) > 380 || Math.abs(dz) > 470) return original;
    const x = dx * c - dz * s, z = dx * s + dz * c;
    if (x < -156 || x > 356) return original;
    const { south, north } = daiyaBanks(x);
    const distance = Math.max(z - north, south - z);
    if (distance < -1) return { height: null, strip: false };
    if (distance > 13) return original;
    const t = Math.max(0, Math.min(1, (distance - 2) / 11));
    const southBank = z < south + 1;
    const rim = a.y + (southBank ? .03 : -.45) + daiyaRise(x);
    let height = rim + (original.height - rim) * t * t * (3 - 2 * t);
    // The walk ends at the south landing but the stone coping continues
    // to the bend at x=110. The paving crosses 8 m terrain triangles
    // whose uphill corners can be over 9 m from the lip. Keep a shallow
    // crossfall under the paving and one grid cell beyond it, then blend
    // back into the bluff over another cell. Only cut, never raise soil.
    if (southBank && x > 0 && x < 126) {
      const shoulder = Math.min(1, x / 8, (126 - x) / 8, (13 - distance) / 3);
      const limit = rim + .015 * (distance + 1);
      height -= Math.max(0, height - limit) * shoulder * shoulder * (3 - 2 * shoulder);
    }
    return { ...original, height };
  }
  return { sample, heightAt: (x, z) => sample(x, z).height, clearOfOtherLegs: field.clearOfOtherLegs };
}
